import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { dialogues, episodes, scenes, shots } from "@/lib/db/schema";
import type { ScenePropBibleIssue } from "./scene-prop-bible";

export interface ShotQaCard {
  id: string;
  sequence: number;
  episodeId: string | null;
  episodeTitle: string;
  sceneTitle: string;
  prompt: string;
  motionScript: string;
  cameraDirection: string;
  compositionGuide: string;
  focalPoint: string;
  duration: number;
  dialogueCount: number;
  lockedChecks: {
    script: boolean;
    motion: boolean;
    camera: boolean;
    scene: boolean;
    composition: boolean;
    focalPoint: boolean;
    audioIntent: boolean;
    duration: boolean;
  };
  readinessScore: number;
  issues: ScenePropBibleIssue[];
  nextAction: string;
}

export interface ShotQaSummary {
  totalShots: number;
  readyShots: number;
  averageReadinessScore: number;
  blockers: number;
  warnings: number;
  nextAction: string;
}

export interface ProjectShotQa {
  summary: ShotQaSummary;
  shots: ShotQaCard[];
}

export interface ShotRepairResult {
  shotId: string;
  sequence: number;
  repairedFields: string[];
}

function hasText(value: string | null | undefined): boolean {
  return Boolean(value?.trim());
}

function clampProductionDuration(duration: number): number {
  if (duration >= 3 && duration <= 12) return duration;
  return 6;
}

export function buildShotRepairPatch(params: {
  shot: typeof shots.$inferSelect;
  scene: typeof scenes.$inferSelect | null;
  dialogueCount: number;
}): { patch: Partial<typeof shots.$inferInsert>; repairedFields: string[] } {
  const { shot, scene, dialogueCount } = params;
  const repairedFields: string[] = [];
  const patch: Partial<typeof shots.$inferInsert> = {};
  const sceneTitle = scene?.title || "固定场景";
  const sceneDescription = scene?.description || "按照项目已有场景资产保持空间结构、光线和主色一致。";
  const basePrompt = shot.prompt || shot.videoScript || `镜头 ${shot.sequence}：${sceneTitle}中出现关键剧情动作，画面保持角色和场景一致。`;

  if (!hasText(shot.prompt) && !hasText(shot.videoScript)) {
    patch.prompt = `${sceneTitle}，${sceneDescription} 镜头聚焦角色的关键动作和情绪变化，保留可复用道具与场景标志。`;
    repairedFields.push("prompt");
  }

  if (!hasText(shot.motionScript)) {
    const duration = clampProductionDuration(shot.duration);
    patch.motionScript = `0-${Math.min(3, duration)}秒：建立${sceneTitle}的空间关系，角色进入画面并做出明确起始动作。 ${Math.min(3, duration)}-${duration}秒：镜头围绕视觉焦点推进，角色完成动作节拍，画面停在清晰可生成的尾帧姿态。`;
    repairedFields.push("motionScript");
  }

  if (!hasText(shot.cameraDirection) || shot.cameraDirection === "static") {
    patch.cameraDirection = "slow push-in";
    repairedFields.push("cameraDirection");
  }

  if (!shot.sceneId && scene) {
    patch.sceneId = scene.id;
    repairedFields.push("sceneId");
  }

  if (!hasText(shot.compositionGuide)) {
    patch.compositionGuide = "rule_of_thirds";
    repairedFields.push("compositionGuide");
  }

  if (!hasText(shot.focalPoint)) {
    patch.focalPoint = "角色表情、关键动作和核心道具";
    repairedFields.push("focalPoint");
  }

  if (!hasText(shot.soundDesign) && !hasText(shot.musicCue) && dialogueCount === 0) {
    patch.soundDesign = `${sceneTitle}环境声、动作细节声和轻微情绪铺底`;
    repairedFields.push("soundDesign");
  }

  if (shot.duration < 3 || shot.duration > 12) {
    patch.duration = 6;
    repairedFields.push("duration");
  }

  if (!hasText(shot.videoScript) && (patch.prompt || hasText(basePrompt))) {
    patch.videoScript = patch.prompt || basePrompt;
    repairedFields.push("videoScript");
  }

  return { patch, repairedFields };
}

export function buildShotQaCard(params: {
  shot: typeof shots.$inferSelect;
  episode: typeof episodes.$inferSelect | null;
  scene: typeof scenes.$inferSelect | null;
  dialogueCount: number;
}): ShotQaCard {
  const { shot, episode, scene, dialogueCount } = params;
  const prompt = shot.prompt || "";
  const motionScript = shot.motionScript || "";
  const cameraDirection = shot.cameraDirection || "";
  const compositionGuide = shot.compositionGuide || "";
  const focalPoint = shot.focalPoint || "";
  const audioText = `${shot.soundDesign || ""} ${shot.musicCue || ""}`;
  const lockedChecks = {
    script: hasText(prompt) || hasText(shot.videoScript),
    motion: hasText(motionScript),
    camera: hasText(cameraDirection) && cameraDirection !== "static",
    scene: Boolean(shot.sceneId && scene),
    composition: hasText(compositionGuide),
    focalPoint: hasText(focalPoint),
    audioIntent: dialogueCount > 0 || hasText(audioText),
    duration: shot.duration >= 3 && shot.duration <= 12,
  };

  const issues: ScenePropBibleIssue[] = [];
  if (!lockedChecks.script) issues.push({ level: "BLOCKER", message: "缺少镜头脚本/画面提示，不能进入付费视频生成。" });
  if (!lockedChecks.scene) issues.push({ level: "BLOCKER", message: "缺少固定场景绑定，画面地点容易漂移。" });
  if (!lockedChecks.motion) issues.push({ level: "WARNING", message: "缺少动作调度，视频容易变成静态图。" });
  if (!lockedChecks.camera) issues.push({ level: "WARNING", message: "缺少镜头运动设计，节奏会显得单调。" });
  if (!lockedChecks.composition) issues.push({ level: "WARNING", message: "缺少构图规则，角色和重点物体可能跑偏。" });
  if (!lockedChecks.focalPoint) issues.push({ level: "WARNING", message: "缺少视觉焦点，AI 容易不知道该突出什么。" });
  if (!lockedChecks.audioIntent) issues.push({ level: "WARNING", message: "缺少对白、音效或音乐意图，后期合片会空。" });
  if (!lockedChecks.duration) issues.push({ level: "WARNING", message: "时长不在 3-12 秒建议区间，容易影响节奏和成本。" });

  const checks = Object.values(lockedChecks);
  const readinessScore = Math.round((checks.filter(Boolean).length / checks.length) * 100);
  const firstBlocker = issues.find((issue) => issue.level === "BLOCKER");
  const firstWarning = issues.find((issue) => issue.level === "WARNING");

  return {
    id: shot.id,
    sequence: shot.sequence,
    episodeId: shot.episodeId,
    episodeTitle: episode ? `EP.${episode.sequence} ${episode.title}` : "未绑定分集",
    sceneTitle: scene?.title || "未绑定场景",
    prompt,
    motionScript,
    cameraDirection,
    compositionGuide,
    focalPoint,
    duration: shot.duration,
    dialogueCount,
    lockedChecks,
    readinessScore,
    issues,
    nextAction: firstBlocker?.message || firstWarning?.message || "镜头已具备离线生产标准，可以进入关键帧和视频验证。",
  };
}

export function buildShotQaSummary(cards: ShotQaCard[]): ShotQaSummary {
  if (cards.length === 0) {
    return {
      totalShots: 0,
      readyShots: 0,
      averageReadinessScore: 0,
      blockers: 0,
      warnings: 0,
      nextAction: "先完成分镜生成，再检查每个镜头是否能进入付费视频生产。",
    };
  }

  const blockers = cards.reduce((sum, card) => sum + card.issues.filter((issue) => issue.level === "BLOCKER").length, 0);
  const warnings = cards.reduce((sum, card) => sum + card.issues.filter((issue) => issue.level === "WARNING").length, 0);
  const readyShots = cards.filter((card) => card.readinessScore >= 85 && !card.issues.some((issue) => issue.level === "BLOCKER")).length;
  const averageReadinessScore = Math.round(cards.reduce((sum, card) => sum + card.readinessScore, 0) / cards.length);

  return {
    totalShots: cards.length,
    readyShots,
    averageReadinessScore,
    blockers,
    warnings,
    nextAction: blockers > 0
      ? "先处理缺脚本、缺场景绑定的镜头，再考虑付费生成。"
      : warnings > 0
        ? "继续补动作、镜头运动、构图焦点和声音意图，提高成片稳定性。"
        : "镜头质检已通过，可以进入零成本关键帧/视频链路验证。",
  };
}

export async function loadProjectShotQa(projectId: string): Promise<ProjectShotQa> {
  const [episodeRows, sceneRows, shotRows] = await Promise.all([
    db.select().from(episodes).where(eq(episodes.projectId, projectId)).orderBy(asc(episodes.sequence)),
    db.select().from(scenes).where(eq(scenes.projectId, projectId)).orderBy(asc(scenes.sequence)),
    db.select().from(shots).where(eq(shots.projectId, projectId)).orderBy(asc(shots.sequence)),
  ]);
  const shotIds = shotRows.map((shot) => shot.id);
  const dialogueRows = shotIds.length
    ? await db.select().from(dialogues).where(inArray(dialogues.shotId, shotIds))
    : [];
  const episodeById = new Map(episodeRows.map((episode) => [episode.id, episode]));
  const sceneById = new Map(sceneRows.map((scene) => [scene.id, scene]));
  const dialogueCountByShotId = new Map<string, number>();
  for (const dialogue of dialogueRows) {
    dialogueCountByShotId.set(dialogue.shotId, (dialogueCountByShotId.get(dialogue.shotId) || 0) + 1);
  }

  const cards = shotRows.map((shot) => buildShotQaCard({
    shot,
    episode: shot.episodeId ? episodeById.get(shot.episodeId) || null : null,
    scene: shot.sceneId ? sceneById.get(shot.sceneId) || null : null,
    dialogueCount: dialogueCountByShotId.get(shot.id) || 0,
  }));

  return {
    summary: buildShotQaSummary(cards),
    shots: cards,
  };
}

export async function repairProjectShotQa(projectId: string, targetShotId?: string): Promise<{
  repairedCount: number;
  results: ShotRepairResult[];
  qa: ProjectShotQa;
}> {
  const [sceneRows, shotRows] = await Promise.all([
    db.select().from(scenes).where(eq(scenes.projectId, projectId)).orderBy(asc(scenes.sequence)),
    db.select().from(shots).where(eq(shots.projectId, projectId)).orderBy(asc(shots.sequence)),
  ]);
  const candidates = targetShotId
    ? shotRows.filter((shot) => shot.id === targetShotId)
    : shotRows;
  const shotIds = candidates.map((shot) => shot.id);
  const dialogueRows = shotIds.length
    ? await db.select().from(dialogues).where(inArray(dialogues.shotId, shotIds))
    : [];
  const sceneById = new Map(sceneRows.map((scene) => [scene.id, scene]));
  const dialogueCountByShotId = new Map<string, number>();
  for (const dialogue of dialogueRows) {
    dialogueCountByShotId.set(dialogue.shotId, (dialogueCountByShotId.get(dialogue.shotId) || 0) + 1);
  }

  const results: ShotRepairResult[] = [];
  for (const shot of candidates) {
    const fallbackScene = (shot.sceneId ? sceneById.get(shot.sceneId) : undefined)
      || sceneRows.find((scene) => scene.episodeId === shot.episodeId)
      || sceneRows[0]
      || null;
    const { patch, repairedFields } = buildShotRepairPatch({
      shot,
      scene: fallbackScene,
      dialogueCount: dialogueCountByShotId.get(shot.id) || 0,
    });
    if (!repairedFields.length) continue;
    await db.update(shots).set(patch).where(eq(shots.id, shot.id));
    results.push({
      shotId: shot.id,
      sequence: shot.sequence,
      repairedFields,
    });
  }

  return {
    repairedCount: results.length,
    results,
    qa: await loadProjectShotQa(projectId),
  };
}
