import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { buildCreditForecast, type CreditForecast } from "@/lib/billing/credits";
import { dialogues, episodes, projects, shotAssets, shots } from "@/lib/db/schema";
import { runEpisodeAutopilot } from "@/lib/episode-workflow/autopilot";
import { buildCommercialForecast, buildEpisodeDirectorMetrics } from "@/lib/episode-workflow/workbench";
import { summarizeEpisodeWorkflow, type EpisodeDeliveryStatus } from "@/lib/episode-workflow/status";
import { getEpisodeWorkflowState } from "@/lib/episode-workflow/store";

export interface DeliveryEpisodeCard {
  id: string;
  title: string;
  sequence: number;
  deliveryStatus: EpisodeDeliveryStatus;
  progressPercent: number;
  finalVideoUrl: string | null;
  shotCount: number;
  totalSeconds: number;
  videoReadyCount: number;
  frameReadyCount: number;
  dialogueCount: number;
  voicedDialogueCount: number;
  assetCount: number;
  readyAssetCount: number;
  blockers: number;
  warnings: number;
  nextAction: string;
}

export interface DeliveryPackageManifest {
  project: {
    id: string;
    title: string;
    status: string;
    finalVideoUrl: string | null;
  };
  summary: {
    totalEpisodes: number;
    deliverableEpisodes: number;
    totalShots: number;
    totalSeconds: number;
    readyVideos: number;
    readyAssets: number;
    totalAssets: number;
    dialogueCount: number;
    voicedDialogueCount: number;
    blockers: number;
    warnings: number;
    exportReady: boolean;
    nextAction: string;
  };
  quote: ReturnType<typeof buildCommercialForecast>;
  credits: CreditForecast;
  episodes: DeliveryEpisodeCard[];
  checklist: Array<{
    id: string;
    label: string;
    passed: boolean;
    detail: string;
  }>;
}

type ProjectRow = Pick<typeof projects.$inferSelect, "id" | "title" | "status" | "finalVideoUrl">;
type EpisodeRow = typeof episodes.$inferSelect;
type ShotRow = typeof shots.$inferSelect;
type AssetRow = typeof shotAssets.$inferSelect;
type DialogueRow = typeof dialogues.$inferSelect;

function activeReadyAssets(assets: AssetRow[]): AssetRow[] {
  return assets.filter((asset) => asset.isActive === 1 && asset.status === "completed" && Boolean(asset.fileUrl));
}

export async function buildDeliveryEpisodeCard(params: {
  projectId: string;
  userId: string;
  episode: EpisodeRow;
  shots: ShotRow[];
  assets: AssetRow[];
  dialogues: DialogueRow[];
}): Promise<DeliveryEpisodeCard> {
  const [workflowState, plan] = await Promise.all([
    getEpisodeWorkflowState(params.episode.id),
    runEpisodeAutopilot({ projectId: params.projectId, episodeId: params.episode.id, userId: params.userId, dryRun: true }),
  ]);
  const summary = summarizeEpisodeWorkflow(workflowState, plan);
  const director = buildEpisodeDirectorMetrics({
    episodeId: params.episode.id,
    shots: params.shots,
    assets: params.assets,
    dialogues: params.dialogues,
  });
  const readyAssets = activeReadyAssets(params.assets);
  const blockers = director.risks.filter((risk) => risk.severity === "BLOCKER").length;
  const warnings = director.risks.filter((risk) => risk.severity === "WARNING").length;

  return {
    id: params.episode.id,
    title: params.episode.title,
    sequence: params.episode.sequence,
    deliveryStatus: summary.deliveryStatus,
    progressPercent: summary.progressPercent,
    finalVideoUrl: params.episode.finalVideoUrl,
    shotCount: director.shotCount,
    totalSeconds: director.totalSeconds,
    videoReadyCount: director.videoReadyCount,
    frameReadyCount: director.frameReadyCount,
    dialogueCount: director.dialogueCount,
    voicedDialogueCount: director.voicedDialogueCount,
    assetCount: params.assets.length,
    readyAssetCount: readyAssets.length,
    blockers,
    warnings,
    nextAction: director.directorAction,
  };
}

export function buildDeliverySummary(project: ProjectRow, episodeCards: DeliveryEpisodeCard[]): DeliveryPackageManifest["summary"] {
  const totalEpisodes = episodeCards.length;
  const deliverableEpisodes = episodeCards.filter((episode) => episode.deliveryStatus === "DELIVERABLE").length;
  const totalShots = episodeCards.reduce((sum, episode) => sum + episode.shotCount, 0);
  const totalSeconds = episodeCards.reduce((sum, episode) => sum + episode.totalSeconds, 0);
  const readyVideos = episodeCards.reduce((sum, episode) => sum + episode.videoReadyCount, 0);
  const totalAssets = episodeCards.reduce((sum, episode) => sum + episode.assetCount, 0);
  const readyAssets = episodeCards.reduce((sum, episode) => sum + episode.readyAssetCount, 0);
  const dialogueCount = episodeCards.reduce((sum, episode) => sum + episode.dialogueCount, 0);
  const voicedDialogueCount = episodeCards.reduce((sum, episode) => sum + episode.voicedDialogueCount, 0);
  const blockers = episodeCards.reduce((sum, episode) => sum + episode.blockers, 0);
  const warnings = episodeCards.reduce((sum, episode) => sum + episode.warnings, 0);
  const exportReady = totalEpisodes > 0 && blockers === 0 && deliverableEpisodes === totalEpisodes;

  return {
    totalEpisodes,
    deliverableEpisodes,
    totalShots,
    totalSeconds,
    readyVideos,
    readyAssets,
    totalAssets,
    dialogueCount,
    voicedDialogueCount,
    blockers,
    warnings,
    exportReady,
    nextAction: totalEpisodes === 0
      ? "先导入剧本并生成分集，才能形成客户交付包。"
      : exportReady
        ? "交付包已满足对外交付条件，可以导出成片和制作资料。"
        : blockers > 0
          ? "先处理阻塞项，避免把缺素材或缺成片的内容交给客户。"
          : "继续补齐成片、配音和素材文件，交付包会自动更新。",
  };
}

export function buildDeliveryChecklist(summary: DeliveryPackageManifest["summary"]): DeliveryPackageManifest["checklist"] {
  return [
    {
      id: "episodes",
      label: "分集结构",
      passed: summary.totalEpisodes > 0,
      detail: summary.totalEpisodes > 0 ? `已有 ${summary.totalEpisodes} 集。` : "还没有分集。",
    },
    {
      id: "shots",
      label: "分镜镜头",
      passed: summary.totalShots > 0,
      detail: summary.totalShots > 0 ? `已有 ${summary.totalShots} 个镜头。` : "还没有镜头。",
    },
    {
      id: "videos",
      label: "镜头视频",
      passed: summary.totalShots > 0 && summary.readyVideos >= summary.totalShots,
      detail: `${summary.readyVideos}/${summary.totalShots} 个镜头视频已就绪。`,
    },
    {
      id: "voice",
      label: "配音音轨",
      passed: summary.dialogueCount === 0 || summary.voicedDialogueCount >= summary.dialogueCount,
      detail: `${summary.voicedDialogueCount}/${summary.dialogueCount} 句对白已有音频。`,
    },
    {
      id: "issues",
      label: "问题清单",
      passed: summary.blockers === 0,
      detail: summary.blockers === 0 ? `剩余 ${summary.warnings} 个提醒项。` : `还有 ${summary.blockers} 个阻塞项。`,
    },
  ];
}

export async function loadProjectDeliveryManifest(projectId: string, userId: string): Promise<DeliveryPackageManifest | null> {
  const [project] = await db
    .select({
      id: projects.id,
      title: projects.title,
      status: projects.status,
      finalVideoUrl: projects.finalVideoUrl,
    })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)));

  if (!project) return null;

  const episodeRows = await db
    .select()
    .from(episodes)
    .where(eq(episodes.projectId, projectId))
    .orderBy(asc(episodes.sequence));
  const episodeIds = episodeRows.map((episode) => episode.id);
  const shotRows = episodeIds.length
    ? await db.select().from(shots).where(inArray(shots.episodeId, episodeIds)).orderBy(asc(shots.sequence))
    : [];
  const shotIds = shotRows.map((shot) => shot.id);
  const [assetRows, dialogueRows] = shotIds.length
    ? await Promise.all([
        db.select().from(shotAssets).where(inArray(shotAssets.shotId, shotIds)),
        db.select().from(dialogues).where(inArray(dialogues.shotId, shotIds)),
      ])
    : [[], []];

  const episodeCards = await Promise.all(episodeRows.map((episode) => {
    const episodeShots = shotRows.filter((shot) => shot.episodeId === episode.id);
    const episodeShotIds = new Set(episodeShots.map((shot) => shot.id));
    return buildDeliveryEpisodeCard({
      episode,
      projectId,
      userId,
      shots: episodeShots,
      assets: assetRows.filter((asset) => episodeShotIds.has(asset.shotId)),
      dialogues: dialogueRows.filter((dialogue) => episodeShotIds.has(dialogue.shotId)),
    });
  }));

  const summary = buildDeliverySummary(project, episodeCards);
  const quote = buildCommercialForecast({
    episodeCount: summary.totalEpisodes,
    totalShots: summary.totalShots,
    totalSeconds: summary.totalSeconds,
    dialogueCount: summary.dialogueCount,
    reworkItems: summary.blockers + summary.warnings,
  });
  const credits = buildCreditForecast({
    estimatedSpendCents: quote.estimatedRealSpendCents,
    minimumQuoteCents: quote.minimumQuoteCents,
    suggestedQuoteCents: quote.suggestedQuoteCents,
    safetyPercent: quote.expectedGrossMarginPercent,
  });

  return {
    project,
    summary,
    quote,
    credits,
    episodes: episodeCards,
    checklist: buildDeliveryChecklist(summary),
  };
}
