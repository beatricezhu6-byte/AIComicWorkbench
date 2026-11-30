import { asc, and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { buildCreditForecast, type CreditForecast } from "@/lib/billing/credits";
import {
  characterCostumes,
  characters,
  dialogues,
  episodeCharacters,
  episodes,
  projects,
  scenes,
  shotAssets,
  shots,
} from "@/lib/db/schema";
import { runEpisodeAutopilot, type AutopilotPlan } from "./autopilot";
import { summarizeEpisodeWorkflow, type EpisodeDeliveryStatus, type EpisodeWorkflowSummary } from "./status";
import type { EpisodeWorkflowState } from "./state-machine";
import { getEpisodeWorkflowState } from "./store";

export interface WorkbenchEpisodeRow {
  id: string;
  title: string;
  sequence: number;
  status: string;
  finalVideoUrl: string | null;
  director: EpisodeDirectorMetrics;
  workflowState: EpisodeWorkflowState;
  plan: AutopilotPlan;
  summary: EpisodeWorkflowSummary;
}

export interface WorkbenchStats {
  totalEpisodes: number;
  deliverableEpisodes: number;
  needsReviewEpisodes: number;
  blockedEpisodes: number;
  inProgressEpisodes: number;
  readyEpisodes: number;
  averageProgressPercent: number;
  mockSpendCents: number;
  totalShots: number;
  totalSeconds: number;
  videoReadyShots: number;
  reworkItems: number;
  estimatedRealSpendCents: number;
  suggestedQuoteCents: number;
  expectedGrossProfitCents: number;
}

export interface ProjectWorkbench {
  project: {
    id: string;
    title: string;
    script: string | null;
    status: string;
    finalVideoUrl: string | null;
  };
  stats: WorkbenchStats;
  assetReadiness: AssetReadiness;
  commercialForecast: WorkbenchCommercialForecast;
  creditForecast: CreditForecast;
  reworkQueue: WorkbenchReworkItem[];
  episodes: WorkbenchEpisodeRow[];
}

export interface AssetReadiness {
  score: number;
  status: "READY" | "NEEDS_ASSETS" | "EMPTY";
  characterCount: number;
  mainCharacterCount: number;
  costumeCount: number;
  sceneCount: number;
  propCount: number;
  assignedEpisodeCount: number;
  blockers: string[];
  warnings: string[];
  nextAction: string;
}

export interface WorkbenchShotRisk {
  shotId: string;
  sequence: number;
  severity: "BLOCKER" | "WARNING";
  reason: string;
  suggestedFix: string;
}

export interface EpisodeDirectorMetrics {
  shotCount: number;
  totalSeconds: number;
  frameReadyCount: number;
  videoPromptReadyCount: number;
  videoReadyCount: number;
  dialogueCount: number;
  voicedDialogueCount: number;
  failedShotCount: number;
  staleShotCount: number;
  riskCount: number;
  risks: WorkbenchShotRisk[];
  directorAction: string;
}

export interface WorkbenchReworkItem {
  id: string;
  episodeId: string;
  episodeTitle: string;
  shotId?: string;
  shotSequence?: number;
  severity: "BLOCKER" | "WARNING";
  reason: string;
  suggestedFix: string;
  openUrl: string;
}

export interface WorkbenchCommercialForecast {
  currency: "CNY";
  estimatedRealSpendCents: number;
  minimumQuoteCents: number;
  suggestedQuoteCents: number;
  expectedGrossProfitCents: number;
  expectedGrossMarginPercent: number;
  assumptions: string[];
}

interface WorldBible {
  props?: unknown[];
  styleRules?: unknown[];
  qaWarnings?: string[];
}

type ShotRow = typeof shots.$inferSelect;
type ShotAssetRow = typeof shotAssets.$inferSelect;
type DialogueRow = typeof dialogues.$inferSelect;

function hasCompletedAsset(assets: ShotAssetRow[], types: ShotAssetRow["type"][]): boolean {
  return assets.some((asset) =>
    asset.isActive === 1 &&
    types.includes(asset.type) &&
    asset.status === "completed" &&
    Boolean(asset.fileUrl),
  );
}

function buildDirectorAction(params: {
  shotCount: number;
  failedShotCount: number;
  staleShotCount: number;
  missingFrameCount: number;
  missingVideoPromptCount: number;
  missingVideoCount: number;
  missingVoiceCount: number;
}): string {
  if (params.shotCount === 0) return "先生成分镜，导演台才有镜头可检查。";
  if (params.failedShotCount > 0) return "先处理失败镜头，避免后面合片时整集卡住。";
  if (params.staleShotCount > 0) return "先刷新过期镜头，保证剧本、角色和画面一致。";
  if (params.missingFrameCount > 0) return "先补齐首尾帧或参考图，再进入视频生成。";
  if (params.missingVideoPromptCount > 0) return "先补齐视频提示词，让每个镜头有明确运镜和动作。";
  if (params.missingVideoCount > 0) return "镜头画面已准备好，下一步批量生成视频。";
  if (params.missingVoiceCount > 0) return "视频已基本就绪，下一步补齐配音和音频检查。";
  return "本集已具备成片条件，可以进入合片和最终质检。";
}

export function buildEpisodeDirectorMetrics(params: {
  episodeId: string;
  shots: ShotRow[];
  assets: ShotAssetRow[];
  dialogues: DialogueRow[];
}): EpisodeDirectorMetrics {
  const assetsByShot = new Map<string, ShotAssetRow[]>();
  for (const asset of params.assets) {
    if (!assetsByShot.has(asset.shotId)) assetsByShot.set(asset.shotId, []);
    assetsByShot.get(asset.shotId)!.push(asset);
  }

  const dialoguesByShot = new Map<string, DialogueRow[]>();
  for (const dialogue of params.dialogues) {
    if (!dialoguesByShot.has(dialogue.shotId)) dialoguesByShot.set(dialogue.shotId, []);
    dialoguesByShot.get(dialogue.shotId)!.push(dialogue);
  }

  const risks: WorkbenchShotRisk[] = [];
  let frameReadyCount = 0;
  let videoPromptReadyCount = 0;
  let videoReadyCount = 0;
  let dialogueCount = 0;
  let voicedDialogueCount = 0;
  let failedShotCount = 0;
  let staleShotCount = 0;
  let missingFrameCount = 0;
  let missingVideoPromptCount = 0;
  let missingVideoCount = 0;
  let missingVoiceCount = 0;

  for (const shot of params.shots) {
    const shotAssetsForShot = assetsByShot.get(shot.id) ?? [];
    const shotDialogues = dialoguesByShot.get(shot.id) ?? [];
    const hasKeyframes =
      hasCompletedAsset(shotAssetsForShot, ["first_frame"]) &&
      hasCompletedAsset(shotAssetsForShot, ["last_frame"]);
    const hasReferenceFrame = hasCompletedAsset(shotAssetsForShot, ["reference"]);
    const hasFrame = hasKeyframes || hasReferenceFrame;
    const hasVideo = hasCompletedAsset(shotAssetsForShot, ["keyframe_video", "reference_video"]);
    const hasVideoPrompt = Boolean((shot.videoPrompt || "").trim());

    if (hasFrame) frameReadyCount += 1;
    if (hasVideoPrompt) videoPromptReadyCount += 1;
    if (hasVideo) videoReadyCount += 1;
    dialogueCount += shotDialogues.length;
    voicedDialogueCount += shotDialogues.filter((dialogue) => Boolean(dialogue.audioUrl)).length;

    if (shot.status === "failed") {
      failedShotCount += 1;
      risks.push({
        shotId: shot.id,
        sequence: shot.sequence,
        severity: "BLOCKER",
        reason: "镜头生成失败",
        suggestedFix: "打开镜头检查失败原因，优先重试或改写提示词。",
      });
    }

    if (shot.isStale === 1) {
      staleShotCount += 1;
      risks.push({
        shotId: shot.id,
        sequence: shot.sequence,
        severity: "WARNING",
        reason: "镜头内容已过期",
        suggestedFix: "根据最新剧本、角色或场景设定重新生成镜头资产。",
      });
    }

    if (!hasFrame) {
      missingFrameCount += 1;
      risks.push({
        shotId: shot.id,
        sequence: shot.sequence,
        severity: "BLOCKER",
        reason: "缺少可用于视频的画面资产",
        suggestedFix: "先生成首尾帧或参考图，再进入视频生成。",
      });
    }

    if (!hasVideoPrompt) {
      missingVideoPromptCount += 1;
      risks.push({
        shotId: shot.id,
        sequence: shot.sequence,
        severity: "WARNING",
        reason: "缺少视频提示词",
        suggestedFix: "补齐运镜、动作、情绪和连续性描述。",
      });
    }

    if (hasFrame && !hasVideo) {
      missingVideoCount += 1;
      risks.push({
        shotId: shot.id,
        sequence: shot.sequence,
        severity: "WARNING",
        reason: "画面已就绪但还没有视频",
        suggestedFix: "进入视频生成队列，生成后再做视频质检。",
      });
    }

    const missingVoice = shotDialogues.filter((dialogue) => !dialogue.audioUrl).length;
    if (missingVoice > 0) {
      missingVoiceCount += missingVoice;
      risks.push({
        shotId: shot.id,
        sequence: shot.sequence,
        severity: "WARNING",
        reason: `有 ${missingVoice} 句对白缺少配音`,
        suggestedFix: "补齐离线配音后再做音频质检和合片。",
      });
    }
  }

  const visibleRisks = risks
    .sort((a, b) => {
      if (a.severity !== b.severity) return a.severity === "BLOCKER" ? -1 : 1;
      return a.sequence - b.sequence;
    })
    .slice(0, 8);

  return {
    shotCount: params.shots.length,
    totalSeconds: params.shots.reduce((sum, shot) => sum + Math.max(1, shot.duration || 0), 0),
    frameReadyCount,
    videoPromptReadyCount,
    videoReadyCount,
    dialogueCount,
    voicedDialogueCount,
    failedShotCount,
    staleShotCount,
    riskCount: risks.length,
    risks: visibleRisks,
    directorAction: buildDirectorAction({
      shotCount: params.shots.length,
      failedShotCount,
      staleShotCount,
      missingFrameCount,
      missingVideoPromptCount,
      missingVideoCount,
      missingVoiceCount,
    }),
  };
}

export function buildCommercialForecast(params: {
  episodeCount: number;
  totalShots: number;
  totalSeconds: number;
  dialogueCount: number;
  reworkItems: number;
}): WorkbenchCommercialForecast {
  if (
    params.episodeCount === 0 &&
    params.totalShots === 0 &&
    params.totalSeconds === 0 &&
    params.dialogueCount === 0 &&
    params.reworkItems === 0
  ) {
    return {
      currency: "CNY",
      estimatedRealSpendCents: 0,
      minimumQuoteCents: 0,
      suggestedQuoteCents: 0,
      expectedGrossProfitCents: 0,
      expectedGrossMarginPercent: 0,
      assumptions: [
        "当前还没有可估算的分集和镜头。",
        "导入剧本并生成分镜后，工作台会自动给出成本和报价建议。",
      ],
    };
  }

  const textCentsPerEpisode = 80;
  const imageCentsPerFrame = 25;
  const videoCentsPerSecond = 180;
  const voiceCentsPerDialogue = 8;
  const assemblyCentsPerEpisode = 30;
  const reworkReserveCents = 200;
  const estimatedRealSpendCents =
    params.episodeCount * textCentsPerEpisode +
    params.totalShots * 2 * imageCentsPerFrame +
    params.totalSeconds * videoCentsPerSecond +
    params.dialogueCount * voiceCentsPerDialogue +
    params.episodeCount * assemblyCentsPerEpisode +
    params.reworkItems * reworkReserveCents;
  const minimumQuoteCents = Math.max(999, Math.ceil(estimatedRealSpendCents * 2.2));
  const suggestedQuoteCents = Math.max(1999, Math.ceil(estimatedRealSpendCents * 3.5));
  const expectedGrossProfitCents = suggestedQuoteCents - estimatedRealSpendCents;

  return {
    currency: "CNY",
    estimatedRealSpendCents,
    minimumQuoteCents,
    suggestedQuoteCents,
    expectedGrossProfitCents,
    expectedGrossMarginPercent: suggestedQuoteCents === 0
      ? 0
      : Math.round((expectedGrossProfitCents / suggestedQuoteCents) * 100),
    assumptions: [
      "当前仍使用离线验证，不会产生真实 API 费用。",
      "估算按文字、双关键帧、视频秒数、配音句数和调整预留计算。",
      "接入真实模型后，只需要替换单价即可得到更准的报价。",
    ],
  };
}

function parseWorldBible(value: string | null): WorldBible {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value) as WorldBible;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function buildAssetReadiness(params: {
  totalEpisodes: number;
  characterCount: number;
  mainCharacterCount: number;
  costumeCount: number;
  sceneCount: number;
  propCount: number;
  assignedEpisodeCount: number;
  worldBibleWarnings: string[];
}): AssetReadiness {
  const blockers: string[] = [];
  const warnings: string[] = [...params.worldBibleWarnings];

  if (params.characterCount === 0) blockers.push("还没有角色库，先导入剧本或手动创建角色。");
  if (params.mainCharacterCount === 0) blockers.push("还没有主角标记，生成参考图前需要确认主配角。");
  if (params.costumeCount < params.mainCharacterCount) warnings.push("主角默认服装没有完全锁定，后续容易变装。");
  if (params.sceneCount === 0) warnings.push("还没有固定场景库，分镜会缺少可复用环境参考。");
  if (params.propCount === 0) warnings.push("还没有关键道具库，重要物件可能在镜头间漂移。");
  if (params.totalEpisodes > 0 && params.assignedEpisodeCount < params.totalEpisodes) {
    warnings.push("部分分集没有绑定角色，进入分镜前需要补齐登场人物。");
  }

  const checks = [
    params.characterCount > 0,
    params.mainCharacterCount > 0,
    params.costumeCount >= Math.max(1, params.mainCharacterCount),
    params.sceneCount > 0,
    params.propCount > 0,
    params.totalEpisodes === 0 || params.assignedEpisodeCount === params.totalEpisodes,
  ];
  const score = Math.round((checks.filter(Boolean).length / checks.length) * 100);
  const status = params.characterCount === 0 && params.totalEpisodes === 0
    ? "EMPTY"
    : blockers.length || warnings.length
      ? "NEEDS_ASSETS"
      : "READY";

  return {
    score,
    status,
    characterCount: params.characterCount,
    mainCharacterCount: params.mainCharacterCount,
    costumeCount: params.costumeCount,
    sceneCount: params.sceneCount,
    propCount: params.propCount,
    assignedEpisodeCount: params.assignedEpisodeCount,
    blockers,
    warnings,
    nextAction: blockers[0] || warnings[0] || "资产已就绪，可以进入分镜和零成本 Mock 验证。",
  };
}

function countByDeliveryStatus(
  episodes: Array<{ summary: Pick<EpisodeWorkflowSummary, "deliveryStatus"> }>,
  status: EpisodeDeliveryStatus,
): number {
  return episodes.filter((episode) => episode.summary.deliveryStatus === status).length;
}

export function buildWorkbenchStats(
  episodes: Array<{
    summary: Pick<EpisodeWorkflowSummary, "deliveryStatus" | "progressPercent">;
    director?: Pick<EpisodeDirectorMetrics, "shotCount" | "totalSeconds" | "videoReadyCount" | "riskCount" | "dialogueCount">;
  }>,
): WorkbenchStats {
  const totalEpisodes = episodes.length;
  const progressTotal = episodes.reduce((sum, episode) => sum + episode.summary.progressPercent, 0);
  const totalShots = episodes.reduce((sum, episode) => sum + (episode.director?.shotCount ?? 0), 0);
  const totalSeconds = episodes.reduce((sum, episode) => sum + (episode.director?.totalSeconds ?? 0), 0);
  const videoReadyShots = episodes.reduce((sum, episode) => sum + (episode.director?.videoReadyCount ?? 0), 0);
  const reworkItems = episodes.reduce((sum, episode) => sum + (episode.director?.riskCount ?? 0), 0);
  const dialogueCount = episodes.reduce((sum, episode) => sum + (episode.director?.dialogueCount ?? 0), 0);
  const forecast = buildCommercialForecast({
    episodeCount: totalEpisodes,
    totalShots,
    totalSeconds,
    dialogueCount,
    reworkItems,
  });

  return {
    totalEpisodes,
    deliverableEpisodes: countByDeliveryStatus(episodes, "DELIVERABLE"),
    needsReviewEpisodes: countByDeliveryStatus(episodes, "NEEDS_REVIEW"),
    blockedEpisodes: countByDeliveryStatus(episodes, "BLOCKED"),
    inProgressEpisodes:
      countByDeliveryStatus(episodes, "IN_PROGRESS") +
      countByDeliveryStatus(episodes, "WAITING_ON_QUEUE"),
    readyEpisodes: countByDeliveryStatus(episodes, "READY_TO_START"),
    averageProgressPercent: totalEpisodes === 0 ? 0 : Math.round(progressTotal / totalEpisodes),
    mockSpendCents: 0,
    totalShots,
    totalSeconds,
    videoReadyShots,
    reworkItems,
    estimatedRealSpendCents: forecast.estimatedRealSpendCents,
    suggestedQuoteCents: forecast.suggestedQuoteCents,
    expectedGrossProfitCents: forecast.expectedGrossProfitCents,
  };
}

export async function loadProjectWorkbench(projectId: string, userId: string): Promise<ProjectWorkbench | null> {
  const [project] = await db
    .select({
      id: projects.id,
      title: projects.title,
      script: projects.script,
      status: projects.status,
      finalVideoUrl: projects.finalVideoUrl,
      worldSetting: projects.worldSetting,
    })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)));

  if (!project) return null;

  const episodeRows = await db
    .select({
      id: episodes.id,
      title: episodes.title,
      sequence: episodes.sequence,
      status: episodes.status,
      finalVideoUrl: episodes.finalVideoUrl,
    })
    .from(episodes)
    .where(eq(episodes.projectId, projectId))
    .orderBy(asc(episodes.sequence));

  const [characterRows, sceneRows, episodeCharacterRows] = await Promise.all([
    db
      .select({
        id: characters.id,
        scope: characters.scope,
      })
      .from(characters)
      .where(eq(characters.projectId, projectId)),
    db
      .select({ id: scenes.id })
      .from(scenes)
      .where(eq(scenes.projectId, projectId)),
    db
      .select({
        episodeId: episodeCharacters.episodeId,
      })
      .from(episodeCharacters),
  ]);

  const costumeRows = characterRows.length
    ? await db
        .select({ id: characterCostumes.id, characterId: characterCostumes.characterId })
        .from(characterCostumes)
    : [];
  const projectCharacterIds = new Set(characterRows.map((character) => character.id));
  const projectCostumeCount = costumeRows.filter((costume) => projectCharacterIds.has(costume.characterId)).length;
  const assignedEpisodeIds = new Set(
    episodeCharacterRows
      .filter((row) => episodeRows.some((episode) => episode.id === row.episodeId))
      .map((row) => row.episodeId),
  );
  const worldBible = parseWorldBible(project.worldSetting);
  const assetReadiness = buildAssetReadiness({
    totalEpisodes: episodeRows.length,
    characterCount: characterRows.length,
    mainCharacterCount: characterRows.filter((character) => character.scope === "main").length,
    costumeCount: projectCostumeCount,
    sceneCount: sceneRows.length,
    propCount: Array.isArray(worldBible.props) ? worldBible.props.length : 0,
    assignedEpisodeCount: assignedEpisodeIds.size,
    worldBibleWarnings: Array.isArray(worldBible.qaWarnings) ? worldBible.qaWarnings : [],
  });

  const shotRows = await db
    .select()
    .from(shots)
    .where(eq(shots.projectId, projectId))
    .orderBy(asc(shots.sequence));
  const shotIds = shotRows.map((shot) => shot.id);
  const [shotAssetRows, dialogueRows] = shotIds.length
    ? await Promise.all([
        db.select().from(shotAssets).where(inArray(shotAssets.shotId, shotIds)),
        db.select().from(dialogues).where(inArray(dialogues.shotId, shotIds)),
      ])
    : [[], []];
  const shotsByEpisode = new Map<string, ShotRow[]>();
  for (const shot of shotRows) {
    if (!shot.episodeId) continue;
    if (!shotsByEpisode.has(shot.episodeId)) shotsByEpisode.set(shot.episodeId, []);
    shotsByEpisode.get(shot.episodeId)!.push(shot);
  }
  const assetsByEpisode = new Map<string, ShotAssetRow[]>();
  for (const asset of shotAssetRows) {
    const shot = shotRows.find((item) => item.id === asset.shotId);
    if (!shot?.episodeId) continue;
    if (!assetsByEpisode.has(shot.episodeId)) assetsByEpisode.set(shot.episodeId, []);
    assetsByEpisode.get(shot.episodeId)!.push(asset);
  }
  const dialoguesByEpisode = new Map<string, DialogueRow[]>();
  for (const dialogue of dialogueRows) {
    const shot = shotRows.find((item) => item.id === dialogue.shotId);
    if (!shot?.episodeId) continue;
    if (!dialoguesByEpisode.has(shot.episodeId)) dialoguesByEpisode.set(shot.episodeId, []);
    dialoguesByEpisode.get(shot.episodeId)!.push(dialogue);
  }

  const workbenchEpisodes: WorkbenchEpisodeRow[] = [];
  for (const episode of episodeRows) {
    const [workflowState, plan] = await Promise.all([
      getEpisodeWorkflowState(episode.id),
      runEpisodeAutopilot({ projectId, episodeId: episode.id, userId, dryRun: true }),
    ]);
    const director = buildEpisodeDirectorMetrics({
      episodeId: episode.id,
      shots: shotsByEpisode.get(episode.id) ?? [],
      assets: assetsByEpisode.get(episode.id) ?? [],
      dialogues: dialoguesByEpisode.get(episode.id) ?? [],
    });

    workbenchEpisodes.push({
      ...episode,
      director,
      workflowState,
      plan,
      summary: summarizeEpisodeWorkflow(workflowState, plan),
    });
  }
  const reworkQueue = workbenchEpisodes.flatMap((episode) => {
    const shotItems = episode.director.risks.map((risk) => ({
      id: `${episode.id}:${risk.shotId}:${risk.reason}`,
      episodeId: episode.id,
      episodeTitle: episode.title,
      shotId: risk.shotId,
      shotSequence: risk.sequence,
      severity: risk.severity,
      reason: risk.reason,
      suggestedFix: risk.suggestedFix,
      openUrl: `/project/${projectId}/episodes/${episode.id}/storyboard`,
    }));
    const workflowItems = episode.summary.needsReview.flatMap((item) =>
      item.issues.map((issue, index) => ({
        id: `${episode.id}:${item.step}:${index}`,
        episodeId: episode.id,
        episodeTitle: episode.title,
        severity: "BLOCKER" as const,
        reason: `${item.step} 需要人工复核`,
        suggestedFix: issue,
        openUrl: `/project/${projectId}/episodes/${episode.id}/storyboard`,
      })),
    );
    return [...workflowItems, ...shotItems];
  }).slice(0, 20);
  const commercialForecast = buildCommercialForecast({
    episodeCount: workbenchEpisodes.length,
    totalShots: workbenchEpisodes.reduce((sum, episode) => sum + episode.director.shotCount, 0),
    totalSeconds: workbenchEpisodes.reduce((sum, episode) => sum + episode.director.totalSeconds, 0),
    dialogueCount: workbenchEpisodes.reduce((sum, episode) => sum + episode.director.dialogueCount, 0),
    reworkItems: reworkQueue.length,
  });
  const creditForecast = buildCreditForecast({
    estimatedSpendCents: commercialForecast.estimatedRealSpendCents,
    minimumQuoteCents: commercialForecast.minimumQuoteCents,
    suggestedQuoteCents: commercialForecast.suggestedQuoteCents,
    safetyPercent: commercialForecast.expectedGrossMarginPercent,
  });

  return {
    project: {
      id: project.id,
      title: project.title,
      script: project.script,
      status: project.status,
      finalVideoUrl: project.finalVideoUrl,
    },
    stats: buildWorkbenchStats(workbenchEpisodes),
    assetReadiness,
    commercialForecast,
    creditForecast,
    reworkQueue,
    episodes: workbenchEpisodes,
  };
}
