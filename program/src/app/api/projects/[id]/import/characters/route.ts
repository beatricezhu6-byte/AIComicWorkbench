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
import { buildImportCharacterExtractPrompt } from "@/lib/ai/prompts/import-character-extract";
import { resolvePrompt } from "@/lib/ai/prompts/resolver";
import { analyzeCharactersOffline, analyzeProductionBibleOffline } from "@/lib/ai/offline-script-analyzer";

export const maxDuration = 300;

interface ExtractedChar {
  name: string;
  frequency: number;
  description: string;
  visualHint?: string;
}

interface ExtractedRelation {
  characterA: string;
  characterB: string;
  relationType: string;
  description?: string;
}

async function generateImportCharacterText(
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
    await addImportLog(projectId, 2, "running", "正在离线分析角色、出场证据和人物关系...");
    const offline = analyzeCharactersOffline(sourceText);
    const productionBible = analyzeProductionBibleOffline(sourceText, offline.characters);
    const characters = offline.characters.map((character) => ({
      ...character,
      scope: character.frequency >= 3 ? ("main" as const) : ("guest" as const),
    }));
    const mainCount = characters.filter((character) => character.scope === "main").length;
    await addImportLog(
      projectId,
      2,
      "done",
      `离线分析完成：${characters.length} 个角色，${mainCount} 个主要角色，${offline.relationships.length} 组关系`,
      { characters, relationships: offline.relationships, analysis: offline.analysis, productionBible },
    );
    return NextResponse.json({
      characters,
      relationships: offline.relationships,
      analysis: offline.analysis,
      productionBible,
    });
  }

  const chunks = chunkText(sourceText);
  const importCharSystem = await resolvePrompt("import_character_extract", { userId, projectId });

  await addImportLog(
    projectId, 2, "running",
    `开始角色提取，共 ${chunks.length} 块`
  );

  // Concurrent extraction from all chunks
  let chunkResults: Array<{ chars: ExtractedChar[]; rels: ExtractedRelation[] }>;
  try {
    chunkResults = await Promise.all(
      chunks.map(async (chunk, idx) => {
        await addImportLog(
          projectId, 2, "running",
          `正在处理第 ${idx + 1}/${chunks.length} 块...`
        );

        const resultText = await generateImportCharacterText(
          textConfig,
          importCharSystem,
          buildImportCharacterExtractPrompt(chunk),
        );

        try {
          const parsed = JSON.parse(extractJSON(resultText));
          // Support both { characters, relationships } and legacy array format
          if (Array.isArray(parsed)) return { chars: parsed as ExtractedChar[], rels: [] as ExtractedRelation[] };
          return { chars: (parsed.characters || []) as ExtractedChar[], rels: (parsed.relationships || []) as ExtractedRelation[] };
        } catch {
          console.error(`[ImportChars] Chunk ${idx + 1} JSON parse failed. Raw:\n${resultText.slice(0, 500)}...`);
          await addImportLog(
            projectId, 2, "running",
            `第 ${idx + 1} 块 JSON 解析失败，正在重试...`
          );
          const retryText = await generateImportCharacterText(
            textConfig,
            importCharSystem,
            buildImportCharacterExtractPrompt(chunk) + "\n\nIMPORTANT: Return COMPLETE, VALID JSON.",
          );
          const parsed = JSON.parse(extractJSON(retryText));
          if (Array.isArray(parsed)) return { chars: parsed as ExtractedChar[], rels: [] as ExtractedRelation[] };
          return { chars: (parsed.characters || []) as ExtractedChar[], rels: (parsed.relationships || []) as ExtractedRelation[] };
        }
      })
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    await addImportLog(projectId, 2, "error", `角色提取失败: ${msg}`);
    return NextResponse.json({ error: msg }, { status: 500 });
  }

  // Merge & deduplicate characters by name, sum frequencies
  const charMap = new Map<string, ExtractedChar>();
  const allRelations: ExtractedRelation[] = [];

  for (const { chars, rels } of chunkResults) {
    for (const c of chars) {
      const key = c.name.toLowerCase().trim();
      const existing = charMap.get(key);
      if (existing) {
        existing.frequency += c.frequency;
        if (c.description.length > existing.description.length) {
          existing.description = c.description;
        }
      } else {
        charMap.set(key, { ...c });
      }
    }
    allRelations.push(...rels);
  }

  const merged = [...charMap.values()].sort((a, b) => b.frequency - a.frequency);

  // Classify: frequency >= 2 = main, else guest
  const result = merged.map((c) => ({
    ...c,
    scope: c.frequency >= 2 ? ("main" as const) : ("guest" as const),
  }));

  // Deduplicate relationships
  const relSet = new Set<string>();
  const uniqueRelations = allRelations.filter((r) => {
    const key = [r.characterA, r.characterB].sort().join("↔");
    if (relSet.has(key)) return false;
    relSet.add(key);
    return true;
  });

  await addImportLog(
    projectId, 2, "done",
    `提取完成，共 ${result.length} 个角色（主角 ${result.filter((c) => c.scope === "main").length}，配角 ${result.filter((c) => c.scope === "guest").length}），${uniqueRelations.length} 个关系`,
    { characters: result, relationships: uniqueRelations }
  );

  return NextResponse.json({ characters: result, relationships: uniqueRelations });
}
