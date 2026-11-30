import { NextResponse } from "next/server";
import { generateText } from "ai";
import { createLanguageModel, extractJSON } from "@/lib/ai/ai-sdk";
import type { ProviderConfig } from "@/lib/ai/ai-sdk";
import { resolveAIProvider } from "@/lib/ai/provider-factory";
import { db } from "@/lib/db";
import { projects } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { getUserIdFromRequest } from "@/lib/get-user-id";
import { addImportLog, chunkText } from "@/lib/import-utils";
import { buildScriptSplitPrompt } from "@/lib/ai/prompts/script-split";
import { resolvePrompt } from "@/lib/ai/prompts/resolver";
import { splitScriptOffline } from "@/lib/ai/offline-script-analyzer";

export const maxDuration = 300;

interface SplitEpisode {
  title: string;
  description: string;
  keywords: string;
  idea: string;
  characters?: string[];
}

interface CharacterSummary {
  name: string;
  scope: string;
}

async function generateImportSplitText(
  config: ProviderConfig,
  system: string,
  prompt: string,
): Promise<string> {
  if (config.protocol === "mock") {
    const ai = resolveAIProvider({ text: config });
    return ai.generateText(prompt, { systemPrompt: system, temperature: 0.3 });
  }

  const jsonMode = {
    openai: { response_format: { type: "json_object" } },
  };
  const model = createLanguageModel(config);
  const result = await generateText({
    model,
    system,
    prompt,
    providerOptions: jsonMode,
  });
  return result.text;
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;
  const userId = getUserIdFromRequest(request);

  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)));

  if (!project) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json()) as {
    text: string;
    allCharacters: CharacterSummary[];
    modelConfig?: { text?: ProviderConfig | null };
  };

  const textConfig: ProviderConfig = body.modelConfig?.text ?? {
    protocol: "mock",
    baseUrl: "",
    apiKey: "",
    modelId: "mock-text",
  };
  const sourceText = body.text?.trim() ? body.text : project.script ?? "";
  if (!sourceText.trim()) {
    return NextResponse.json({ error: "请先上传或填写剧本内容" }, { status: 400 });
  }

  if (textConfig.protocol === "mock") {
    await addImportLog(projectId, 3, "running", "正在按章节、场景和可生产时长离线拆分剧集...");
    const episodes = splitScriptOffline(sourceText, body.allCharacters.map((character) => character.name));
    const warningCount = episodes.reduce((total, episode) => total + episode.qaWarnings.length, 0);
    await addImportLog(
      projectId,
      3,
      "done",
      `离线分集完成：${episodes.length} 集，发现 ${warningCount} 条待确认项`,
      { episodes },
    );
    return NextResponse.json({ episodes });
  }

  const chunks = chunkText(sourceText);
  const scriptSplitSystem = await resolvePrompt("script_split", { userId, projectId });

  await addImportLog(
    projectId, 3, "running",
    `开始自动分集，共 ${chunks.length} 块`
  );

  // Build character context for prompt
  const allNames = body.allCharacters.map((c) => c.name);
  const charContext = allNames.length > 0
    ? `\n\nAll extracted characters (assign each to ONLY the episodes where they actually appear): ${allNames.join(", ")}`
    : "";

  let allEpisodes: SplitEpisode[];
  try {
    const chunkResults = await Promise.all(
      chunks.map(async (chunk, idx) => {
        await addImportLog(
          projectId, 3, "running",
          `正在处理第 ${idx + 1}/${chunks.length} 块...`
        );

        const prompt = buildScriptSplitPrompt(
          chunk + charContext,
          { chunkIndex: idx, totalChunks: chunks.length, episodeOffset: 0 }
        );

        const resultText = await generateImportSplitText(
          textConfig,
          scriptSplitSystem,
          prompt,
        );

        try {
          return JSON.parse(extractJSON(resultText)) as SplitEpisode[];
        } catch {
          console.error(`[ImportSplit] Chunk ${idx + 1} JSON parse failed. Raw output:\n${resultText.slice(0, 500)}...`);
          await addImportLog(
            projectId, 3, "running",
            `第 ${idx + 1} 块 JSON 解析失败，正在重试...`
          );
          const retryText = await generateImportSplitText(
            textConfig,
            scriptSplitSystem,
            prompt + "\n\nIMPORTANT: Return COMPLETE, VALID JSON. Fewer episodes is better than broken JSON.",
          );
          return JSON.parse(extractJSON(retryText)) as SplitEpisode[];
        }
      })
    );
    allEpisodes = chunkResults.flat();
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    await addImportLog(projectId, 3, "error", `分集失败: ${msg}`);
    return NextResponse.json({ error: msg }, { status: 500 });
  }

  await addImportLog(
    projectId, 3, "done",
    `分集完成，共 ${allEpisodes.length} 集`,
    { episodes: allEpisodes }
  );

  return NextResponse.json({ episodes: allEpisodes });
}
