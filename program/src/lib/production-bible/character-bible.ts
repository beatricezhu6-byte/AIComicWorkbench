import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  characterCostumes,
  characterRelations,
  characters,
  episodeCharacters,
  episodes,
} from "@/lib/db/schema";

export interface CharacterBibleCostume {
  id: string;
  name: string;
  description: string | null;
  referenceImage: string | null;
}

export interface CharacterBibleEpisode {
  id: string;
  title: string;
  sequence: number;
}

export interface CharacterBibleRelation {
  id: string;
  targetCharacterId: string;
  targetName: string;
  relationType: string;
  description: string | null;
}

export interface CharacterBibleIssue {
  level: "BLOCKER" | "WARNING";
  message: string;
}

export interface CharacterBibleCard {
  id: string;
  name: string;
  scope: "main" | "guest";
  episodeId: string | null;
  description: string;
  visualHint: string | null;
  referenceImage: string | null;
  referenceImageHistoryCount: number;
  performanceStyle: string;
  heightCm: number;
  bodyType: string;
  costumes: CharacterBibleCostume[];
  episodes: CharacterBibleEpisode[];
  relations: CharacterBibleRelation[];
  lockedAssets: {
    portrait: boolean;
    fullBody: boolean;
    expressionSheet: boolean;
    poseSheet: boolean;
    costume: boolean;
  };
  consistencyScore: number;
  issues: CharacterBibleIssue[];
  nextAction: string;
}

export interface CharacterBibleSummary {
  totalCharacters: number;
  mainCharacters: number;
  lockedCharacters: number;
  averageConsistencyScore: number;
  blockers: number;
  warnings: number;
  nextAction: string;
}

export interface ProjectCharacterBible {
  summary: CharacterBibleSummary;
  characters: CharacterBibleCard[];
}

function parseHistoryCount(value: string | null): number {
  if (!value) return 0;
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

function hasKeyword(text: string, keywords: string[]): boolean {
  const lower = text.toLowerCase();
  return keywords.some((keyword) => lower.includes(keyword.toLowerCase()));
}

export function buildCharacterBibleCard(params: {
  character: typeof characters.$inferSelect;
  costumes: CharacterBibleCostume[];
  episodes: CharacterBibleEpisode[];
  relations: CharacterBibleRelation[];
}): CharacterBibleCard {
  const { character, costumes, episodes, relations } = params;
  const description = character.description || "";
  const visualHint = character.visualHint || "";
  const performanceStyle = character.performanceStyle || "";
  const costumeText = costumes.map((costume) => `${costume.name} ${costume.description || ""}`).join(" ");
  const memoryText = `${description} ${visualHint} ${performanceStyle} ${costumeText}`;
  const lockedAssets = {
    portrait: Boolean(character.referenceImage),
    fullBody: hasKeyword(memoryText, ["全身", "full body", "full-body", "身高", "体型"]),
    expressionSheet: hasKeyword(memoryText, ["表情", "expression", "情绪", "哭", "笑", "怒"]),
    poseSheet: hasKeyword(memoryText, ["姿势", "pose", "动作", "手势", "站姿"]),
    costume: costumes.length > 0,
  };
  const issues: CharacterBibleIssue[] = [];

  if (!lockedAssets.portrait) issues.push({ level: "BLOCKER", message: "缺少角色标准参考图。" });
  if (!description.trim()) issues.push({ level: "BLOCKER", message: "缺少角色核心描述。" });
  if (!visualHint.trim()) issues.push({ level: "WARNING", message: "缺少视觉提示词，后续画面容易漂移。" });
  if (!lockedAssets.fullBody) issues.push({ level: "WARNING", message: "缺少全身/身高/体型锁定信息。" });
  if (!lockedAssets.expressionSheet) issues.push({ level: "WARNING", message: "缺少表情表或情绪表达规则。" });
  if (!lockedAssets.poseSheet) issues.push({ level: "WARNING", message: "缺少标志性姿势或动作规则。" });
  if (!lockedAssets.costume) issues.push({ level: "WARNING", message: "缺少服装版本，跨镜头容易变装。" });
  if (episodes.length === 0) issues.push({ level: "WARNING", message: "还没有绑定登场分集。" });

  const checks = [
    lockedAssets.portrait,
    Boolean(description.trim()),
    Boolean(visualHint.trim()),
    lockedAssets.fullBody,
    lockedAssets.expressionSheet,
    lockedAssets.poseSheet,
    lockedAssets.costume,
    episodes.length > 0,
  ];
  const consistencyScore = Math.round((checks.filter(Boolean).length / checks.length) * 100);
  const firstBlocker = issues.find((issue) => issue.level === "BLOCKER");
  const firstWarning = issues.find((issue) => issue.level === "WARNING");

  return {
    id: character.id,
    name: character.name,
    scope: character.scope,
    episodeId: character.episodeId,
    description,
    visualHint: character.visualHint,
    referenceImage: character.referenceImage,
    referenceImageHistoryCount: parseHistoryCount(character.referenceImageHistory),
    performanceStyle,
    heightCm: character.heightCm || 0,
    bodyType: character.bodyType || "average",
    costumes,
    episodes,
    relations,
    lockedAssets,
    consistencyScore,
    issues,
    nextAction: firstBlocker?.message || firstWarning?.message || "角色记忆已基本锁定，可以进入分镜和画面生成。",
  };
}

export function buildCharacterBibleSummary(cards: CharacterBibleCard[]): CharacterBibleSummary {
  if (cards.length === 0) {
    return {
      totalCharacters: 0,
      mainCharacters: 0,
      lockedCharacters: 0,
      averageConsistencyScore: 0,
      blockers: 0,
      warnings: 0,
      nextAction: "先导入剧本或创建角色，再建立角色记忆库。",
    };
  }

  const blockers = cards.reduce((sum, card) => sum + card.issues.filter((issue) => issue.level === "BLOCKER").length, 0);
  const warnings = cards.reduce((sum, card) => sum + card.issues.filter((issue) => issue.level === "WARNING").length, 0);
  const lockedCharacters = cards.filter((card) => card.consistencyScore >= 85 && !card.issues.some((issue) => issue.level === "BLOCKER")).length;
  const averageConsistencyScore = cards.length === 0
    ? 0
    : Math.round(cards.reduce((sum, card) => sum + card.consistencyScore, 0) / cards.length);

  return {
    totalCharacters: cards.length,
    mainCharacters: cards.filter((card) => card.scope === "main").length,
    lockedCharacters,
    averageConsistencyScore,
    blockers,
    warnings,
    nextAction: blockers > 0
      ? "先补齐标准参考图和核心描述，再进入付费生成。"
      : warnings > 0
        ? "继续补齐全身、表情、姿势和服装版本，提高角色一致性。"
        : "角色记忆库已就绪，可以进入商业级分镜生产。",
  };
}

export async function loadProjectCharacterBible(projectId: string): Promise<ProjectCharacterBible> {
  const characterRows = await db
    .select()
    .from(characters)
    .where(eq(characters.projectId, projectId));
  const characterIds = characterRows.map((character) => character.id);

  const [costumeRows, relationRows, episodeRows, episodeCharacterRows] = characterIds.length
    ? await Promise.all([
        db.select().from(characterCostumes).where(inArray(characterCostumes.characterId, characterIds)),
        db.select().from(characterRelations).where(eq(characterRelations.projectId, projectId)),
        db.select().from(episodes).where(eq(episodes.projectId, projectId)).orderBy(asc(episodes.sequence)),
        db.select().from(episodeCharacters),
      ])
    : [[], [], [], []];

  const characterById = new Map(characterRows.map((character) => [character.id, character]));
  const episodeById = new Map(episodeRows.map((episode) => [episode.id, episode]));

  const cards = characterRows.map((character) => {
    const costumes = costumeRows
      .filter((costume) => costume.characterId === character.id)
      .map((costume) => ({
        id: costume.id,
        name: costume.name,
        description: costume.description,
        referenceImage: costume.referenceImage,
      }));
    const linkedEpisodes = episodeCharacterRows
      .filter((link) => link.characterId === character.id)
      .map((link) => episodeById.get(link.episodeId))
      .filter((episode): episode is NonNullable<typeof episode> => Boolean(episode))
      .map((episode) => ({
        id: episode.id,
        title: episode.title,
        sequence: episode.sequence,
      }));
    if (character.episodeId) {
      const guestEpisode = episodeById.get(character.episodeId);
      if (guestEpisode && !linkedEpisodes.some((episode) => episode.id === guestEpisode.id)) {
        linkedEpisodes.push({
          id: guestEpisode.id,
          title: guestEpisode.title,
          sequence: guestEpisode.sequence,
        });
      }
    }
    const relations = relationRows
      .filter((relation) => relation.characterAId === character.id || relation.characterBId === character.id)
      .map((relation) => {
        const targetId = relation.characterAId === character.id ? relation.characterBId : relation.characterAId;
        const target = characterById.get(targetId);
        return {
          id: relation.id,
          targetCharacterId: targetId,
          targetName: target?.name || "未知角色",
          relationType: relation.relationType,
          description: relation.description,
        };
      });

    return buildCharacterBibleCard({ character, costumes, episodes: linkedEpisodes, relations });
  });

  cards.sort((a, b) => {
    if (a.scope !== b.scope) return a.scope === "main" ? -1 : 1;
    return a.name.localeCompare(b.name, "zh-CN");
  });

  return {
    summary: buildCharacterBibleSummary(cards),
    characters: cards,
  };
}
