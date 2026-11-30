import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { projects, episodes, characters, episodeCharacters, characterRelations, scenes, characterCostumes } from "@/lib/db/schema";
import { eq, and, max } from "drizzle-orm";
import { id as genId } from "@/lib/id";
import { getUserIdFromRequest } from "@/lib/get-user-id";
import { addImportLog } from "@/lib/import-utils";

export const maxDuration = 60;

interface EpisodeData {
  title: string;
  description: string;
  keywords: string;
  idea: string;
  script?: string;
  characters?: string[];
}

interface CharacterData {
  name: string;
  scope: "main" | "guest";
  description: string;
  visualHint?: string;
}

interface ProductionBibleItem {
  name: string;
  type: "scene" | "prop" | "costume";
  description: string;
  visualHint: string;
  frequency: number;
  confidence?: "high" | "medium" | "low";
  evidence?: string[];
  linkedCharacters?: string[];
  qaWarnings?: string[];
}

interface ProductionBibleData {
  scenes?: ProductionBibleItem[];
  props?: ProductionBibleItem[];
  costumes?: ProductionBibleItem[];
  styleRules?: string[];
  qaWarnings?: string[];
}

function extractEpisodeScript(episode: EpisodeData): string {
  if (episode.script?.trim()) return episode.script.trim();
  const marker = "【原文素材】";
  const markerIndex = episode.idea.indexOf(marker);
  if (markerIndex >= 0) {
    return episode.idea.slice(markerIndex + marker.length).trim();
  }
  return episode.idea.trim();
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
    episodes: EpisodeData[];
    characters: CharacterData[];
    relationships?: Array<{
      characterA: string;
      characterB: string;
      relationType: string;
      description?: string;
    }>;
    productionBible?: ProductionBibleData;
    sourceText?: string;
  };

  if (body.sourceText?.trim()) {
    await db
      .update(projects)
      .set({ script: body.sourceText, updatedAt: new Date() })
      .where(eq(projects.id, projectId));
  }

  await addImportLog(
    projectId, 4, "running",
    `开始创建 ${body.episodes.length} 集和 ${body.characters.length} 个角色`
  );

  // 1. Create all characters (main + guest), build name→id map
  const charIdByName = new Map<string, string>();
  for (const char of body.characters) {
    const charId = genId();
    await db.insert(characters).values({
      id: charId,
      projectId,
      name: char.name,
      description: char.description,
      visualHint: char.visualHint ?? "",
      scope: char.scope,
      episodeId: null, // all characters are project-level now
    });
    charIdByName.set(char.name.toLowerCase().trim(), charId);
  }

  // 1a. Persist confirmed default costumes so the first frame/video stages can reuse them.
  if (body.productionBible?.costumes?.length) {
    for (const costume of body.productionBible.costumes) {
      const ownerName = body.characters.find((char) => costume.name.startsWith(char.name))?.name
        || costume.linkedCharacters?.[0];
      if (!ownerName) continue;
      const characterId = charIdByName.get(ownerName.toLowerCase().trim());
      if (!characterId) continue;
      await db.insert(characterCostumes).values({
        id: genId(),
        characterId,
        name: costume.name,
        description: [costume.visualHint, costume.description].filter(Boolean).join("\n"),
      });
    }
  }

  // 1b. Create character relationships
  if (body.relationships?.length) {
    for (const rel of body.relationships) {
      const aId = charIdByName.get(rel.characterA.toLowerCase().trim());
      const bId = charIdByName.get(rel.characterB.toLowerCase().trim());
      if (aId && bId && aId !== bId) {
        try {
          await db.insert(characterRelations).values({
            id: genId(),
            projectId,
            characterAId: aId,
            characterBId: bId,
            relationType: rel.relationType || "neutral",
            description: rel.description || "",
          });
        } catch {
          // skip duplicates
        }
      }
    }
  }

  await addImportLog(
    projectId, 4, "running",
    `已创建 ${body.characters.length} 个角色${body.relationships?.length ? `和 ${body.relationships.length} 个关系` : ""}`
  );

  // 2. Create episodes
  const [seqResult] = await db
    .select({ maxSeq: max(episodes.sequence) })
    .from(episodes)
    .where(eq(episodes.projectId, projectId));

  let seq = (seqResult?.maxSeq ?? 0) + 1;

  const created = [];
  for (const ep of body.episodes) {
    const [row] = await db
      .insert(episodes)
      .values({
        id: genId(),
        projectId,
        title: ep.title,
        description: ep.description || "",
        keywords: ep.keywords || "",
        idea: ep.idea || "",
        script: extractEpisodeScript(ep),
        sequence: seq++,
      })
      .returning();
    created.push(row);
  }

  // 2a. Persist reusable scenes against the first created episode for now.
  // The storyboard stage can fan these project-level scene concepts out to individual shots.
  const sceneAnchorEpisodeId = created[0]?.id;
  if (sceneAnchorEpisodeId && body.productionBible?.scenes?.length) {
    for (let i = 0; i < body.productionBible.scenes.length; i += 1) {
      const scene = body.productionBible.scenes[i];
      await db.insert(scenes).values({
        id: genId(),
        projectId,
        episodeId: sceneAnchorEpisodeId,
        title: scene.name,
        description: [scene.visualHint, scene.description].filter(Boolean).join("\n"),
        lighting: scene.evidence?.[0] || "",
        colorPalette: scene.confidence || "",
        sequence: i + 1,
      });
    }
  }

  if (body.productionBible) {
    const worldBible = {
      source: "offline-import-production-bible",
      props: body.productionBible.props || [],
      styleRules: body.productionBible.styleRules || [],
      qaWarnings: body.productionBible.qaWarnings || [],
    };
    await db.update(projects).set({
      worldSetting: JSON.stringify(worldBible, null, 2),
      updatedAt: new Date(),
    }).where(eq(projects.id, projectId));
  }

  // 3. Create episode_characters relations
  let relationCount = 0;
  for (let i = 0; i < body.episodes.length; i++) {
    const epData = body.episodes[i];
    const episodeId = created[i]?.id;
    if (!episodeId || !epData.characters) continue;

    for (const charName of epData.characters) {
      const charId = charIdByName.get(charName.toLowerCase().trim());
      if (!charId) continue;
      await db.insert(episodeCharacters).values({
        id: genId(),
        episodeId,
        characterId: charId,
      });
      relationCount++;
    }
  }

  await addImportLog(
    projectId, 4, "done",
    `导入完成！创建了 ${body.characters.length} 个角色和 ${created.length} 集（${relationCount} 个角色分配）`,
    { episodeCount: created.length, characterCount: body.characters.length }
  );

  return NextResponse.json({
    episodes: created,
    characterCount: body.characters.length,
  }, { status: 201 });
}
