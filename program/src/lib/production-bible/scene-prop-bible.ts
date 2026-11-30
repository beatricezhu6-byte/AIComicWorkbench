import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { episodes, projects, scenes, shots } from "@/lib/db/schema";

export interface ScenePropBibleIssue {
  level: "BLOCKER" | "WARNING";
  message: string;
}

export interface SceneBibleEpisode {
  id: string;
  title: string;
  sequence: number;
}

export interface SceneBibleCard {
  id: string;
  title: string;
  description: string;
  lighting: string;
  colorPalette: string;
  sequence: number;
  episode: SceneBibleEpisode | null;
  shotCount: number;
  linkedProps: string[];
  lockedAssets: {
    layout: boolean;
    lighting: boolean;
    palette: boolean;
    props: boolean;
    shotUsage: boolean;
  };
  consistencyScore: number;
  issues: ScenePropBibleIssue[];
  nextAction: string;
}

export interface PropBibleCard {
  id: string;
  name: string;
  description: string;
  visualHint: string;
  frequency: number;
  confidence: "high" | "medium" | "low" | "unknown";
  linkedCharacters: string[];
  linkedScenes: string[];
  issues: ScenePropBibleIssue[];
  locked: boolean;
  nextAction: string;
}

export interface StyleRuleCard {
  id: string;
  description: string;
}

export interface ScenePropBibleSummary {
  sceneCount: number;
  propCount: number;
  lockedScenes: number;
  lockedProps: number;
  averageSceneScore: number;
  blockers: number;
  warnings: number;
  nextAction: string;
}

export interface ProjectScenePropBible {
  summary: ScenePropBibleSummary;
  scenes: SceneBibleCard[];
  props: PropBibleCard[];
  styleRules: StyleRuleCard[];
  qaWarnings: string[];
}

interface WorldBibleData {
  props?: unknown[];
  styleRules?: unknown[];
  qaWarnings?: unknown[];
}

function parseWorldBible(value: string | null): WorldBibleData {
  if (!value?.trim()) return {};
  try {
    const parsed = JSON.parse(value) as unknown;
    return typeof parsed === "object" && parsed !== null ? parsed as WorldBibleData : {};
  } catch {
    return {};
  }
}

function getString(source: unknown, key: string): string {
  if (typeof source !== "object" || source === null) return "";
  const value = (source as Record<string, unknown>)[key];
  return typeof value === "string" ? value.trim() : "";
}

function getNumber(source: unknown, key: string): number {
  if (typeof source !== "object" || source === null) return 0;
  const value = (source as Record<string, unknown>)[key];
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function getStringArray(source: unknown, key: string): string[] {
  if (typeof source !== "object" || source === null) return [];
  const value = (source as Record<string, unknown>)[key];
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
}

function normalizeConfidence(value: string): PropBibleCard["confidence"] {
  if (value === "high" || value === "medium" || value === "low") return value;
  return "unknown";
}

export function buildPropBibleCard(input: unknown, index: number, sceneTitles: string[]): PropBibleCard {
  const name = typeof input === "string"
    ? input.trim()
    : getString(input, "name") || getString(input, "title") || `道具 ${index + 1}`;
  const description = typeof input === "string"
    ? ""
    : getString(input, "description");
  const visualHint = typeof input === "string"
    ? ""
    : getString(input, "visualHint") || getString(input, "visual") || getString(input, "prompt");
  const frequency = typeof input === "string" ? 0 : getNumber(input, "frequency");
  const confidence = typeof input === "string" ? "unknown" : normalizeConfidence(getString(input, "confidence"));
  const linkedCharacters = getStringArray(input, "linkedCharacters");
  const evidence = getStringArray(input, "evidence");
  const linkedScenes = sceneTitles.filter((title) => {
    const haystack = `${description} ${visualHint} ${evidence.join(" ")}`;
    return haystack.includes(title);
  });

  const issues: ScenePropBibleIssue[] = [];
  if (!description && !visualHint) {
    issues.push({ level: "BLOCKER", message: "缺少可复用道具的造型、材质或尺寸描述。" });
  }
  if (frequency > 0 && frequency < 3) {
    issues.push({ level: "WARNING", message: "出现次数偏少，确认是否值得进入固定道具库。" });
  }
  if (!linkedScenes.length && sceneTitles.length > 0) {
    issues.push({ level: "WARNING", message: "还没有绑定到固定场景，分镜时容易漏用或错用。" });
  }

  const locked = issues.every((issue) => issue.level !== "BLOCKER") && Boolean(description || visualHint);
  const firstBlocker = issues.find((issue) => issue.level === "BLOCKER");
  const firstWarning = issues.find((issue) => issue.level === "WARNING");

  return {
    id: `${index}:${name}`,
    name,
    description,
    visualHint,
    frequency,
    confidence,
    linkedCharacters,
    linkedScenes,
    issues,
    locked,
    nextAction: firstBlocker?.message || firstWarning?.message || "道具形态已可复用，后续需要补标准图和使用场景。",
  };
}

export function buildSceneBibleCard(params: {
  scene: typeof scenes.$inferSelect;
  episode: typeof episodes.$inferSelect | null;
  shotCount: number;
  propNames: string[];
}): SceneBibleCard {
  const { scene, episode, shotCount, propNames } = params;
  const title = scene.title || "未命名场景";
  const description = scene.description || "";
  const lighting = scene.lighting || "";
  const colorPalette = scene.colorPalette || "";
  const sceneText = `${title} ${description} ${lighting} ${colorPalette}`;
  const linkedProps = propNames.filter((propName) => sceneText.includes(propName));
  const lockedAssets = {
    layout: Boolean(description.trim()),
    lighting: Boolean(lighting.trim()),
    palette: Boolean(colorPalette.trim()),
    props: linkedProps.length > 0 || propNames.length === 0,
    shotUsage: shotCount > 0,
  };

  const issues: ScenePropBibleIssue[] = [];
  if (!lockedAssets.layout) issues.push({ level: "BLOCKER", message: "缺少固定空间布局描述，镜头生成时地点容易漂移。" });
  if (!lockedAssets.lighting) issues.push({ level: "WARNING", message: "缺少固定光源/时间段，跨镜头光线容易不一致。" });
  if (!lockedAssets.palette) issues.push({ level: "WARNING", message: "缺少主色板，合片时画面风格容易跳。" });
  if (!lockedAssets.props) issues.push({ level: "WARNING", message: "没有和道具库建立关联，关键物件容易丢失。" });
  if (!lockedAssets.shotUsage) issues.push({ level: "WARNING", message: "还没有分镜镜头使用这个场景。" });

  const checks = [
    lockedAssets.layout,
    lockedAssets.lighting,
    lockedAssets.palette,
    lockedAssets.props,
    lockedAssets.shotUsage,
  ];
  const consistencyScore = Math.round((checks.filter(Boolean).length / checks.length) * 100);
  const firstBlocker = issues.find((issue) => issue.level === "BLOCKER");
  const firstWarning = issues.find((issue) => issue.level === "WARNING");

  return {
    id: scene.id,
    title,
    description,
    lighting,
    colorPalette,
    sequence: scene.sequence,
    episode: episode
      ? { id: episode.id, title: episode.title, sequence: episode.sequence }
      : null,
    shotCount,
    linkedProps,
    lockedAssets,
    consistencyScore,
    issues,
    nextAction: firstBlocker?.message || firstWarning?.message || "场景资产已具备复用基础，可以补场景标准图后进入付费生成。",
  };
}

export function buildScenePropBibleSummary(
  sceneCards: SceneBibleCard[],
  propCards: PropBibleCard[],
  qaWarnings: string[],
): ScenePropBibleSummary {
  if (sceneCards.length === 0 && propCards.length === 0) {
    return {
      sceneCount: 0,
      propCount: 0,
      lockedScenes: 0,
      lockedProps: 0,
      averageSceneScore: 0,
      blockers: 0,
      warnings: qaWarnings.length,
      nextAction: "先导入剧本或生成固定场景，再建立场景/道具资产库。",
    };
  }

  const blockers = sceneCards.reduce((sum, card) => sum + card.issues.filter((issue) => issue.level === "BLOCKER").length, 0)
    + propCards.reduce((sum, card) => sum + card.issues.filter((issue) => issue.level === "BLOCKER").length, 0);
  const warnings = sceneCards.reduce((sum, card) => sum + card.issues.filter((issue) => issue.level === "WARNING").length, 0)
    + propCards.reduce((sum, card) => sum + card.issues.filter((issue) => issue.level === "WARNING").length, 0)
    + qaWarnings.length;
  const lockedScenes = sceneCards.filter((card) => card.consistencyScore >= 80 && !card.issues.some((issue) => issue.level === "BLOCKER")).length;
  const lockedProps = propCards.filter((card) => card.locked).length;
  const averageSceneScore = sceneCards.length
    ? Math.round(sceneCards.reduce((sum, card) => sum + card.consistencyScore, 0) / sceneCards.length)
    : 0;

  return {
    sceneCount: sceneCards.length,
    propCount: propCards.length,
    lockedScenes,
    lockedProps,
    averageSceneScore,
    blockers,
    warnings,
    nextAction: blockers > 0
      ? "先补齐固定空间布局和关键道具描述，再进入批量画面生成。"
      : warnings > 0
        ? "继续补光线、色板、道具绑定和分镜引用，让场景可稳定复用。"
        : "场景/道具资产已具备商业生产基础，可以进入标准图和镜头验证。",
  };
}

export async function loadProjectScenePropBible(projectId: string): Promise<ProjectScenePropBible> {
  const [project] = await db.select().from(projects).where(eq(projects.id, projectId));
  const worldBible = parseWorldBible(project?.worldSetting || null);
  const qaWarnings = (worldBible.qaWarnings || []).filter((item): item is string => typeof item === "string");
  const styleRules = (worldBible.styleRules || [])
    .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    .map((description, index) => ({ id: `rule-${index + 1}`, description }));

  const [sceneRows, episodeRows, shotRows] = await Promise.all([
    db.select().from(scenes).where(eq(scenes.projectId, projectId)).orderBy(asc(scenes.sequence)),
    db.select().from(episodes).where(eq(episodes.projectId, projectId)).orderBy(asc(episodes.sequence)),
    db.select().from(shots).where(eq(shots.projectId, projectId)),
  ]);

  const episodeById = new Map(episodeRows.map((episode) => [episode.id, episode]));
  const propCards = (worldBible.props || [])
    .map((item, index) => buildPropBibleCard(item, index, sceneRows.map((scene) => scene.title || "")))
    .sort((a, b) => b.frequency - a.frequency || a.name.localeCompare(b.name, "zh-CN"));

  const sceneCards = sceneRows.map((scene) => buildSceneBibleCard({
    scene,
    episode: episodeById.get(scene.episodeId) || null,
    shotCount: shotRows.filter((shot) => shot.sceneId === scene.id).length,
    propNames: propCards.map((prop) => prop.name),
  }));

  return {
    summary: buildScenePropBibleSummary(sceneCards, propCards, qaWarnings),
    scenes: sceneCards,
    props: propCards,
    styleRules,
    qaWarnings,
  };
}
