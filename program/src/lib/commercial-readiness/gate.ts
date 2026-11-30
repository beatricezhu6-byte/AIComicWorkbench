import { loadProjectDeliveryManifest } from "@/lib/delivery/project-delivery";
import { loadProjectWorkbench } from "@/lib/episode-workflow/workbench";
import { centsToCredits } from "@/lib/billing/credits";
import { loadProjectShotQa, repairProjectShotQa } from "@/lib/production-bible/shot-qa";
import { autofixStoryboard } from "@/lib/production-bible/storyboard-autofix";
import { generateMockVisualAssets, loadVisualAssetLibrary } from "@/lib/visual-assets/library";

export interface CommercialReadinessGateItem {
  id: string;
  label: string;
  score: number;
  status: "PASSED" | "WARNING" | "BLOCKED";
  detail: string;
  nextAction: string;
}

export interface CommercialReadinessGate {
  score: number;
  status: "READY_FOR_PAID_MODEL" | "OFFLINE_HARDENING_NEEDED" | "BLOCKED";
  paidModelAllowed: boolean;
  nextAction: string;
  estimatedCredits: number;
  suggestedCredits: number;
  items: CommercialReadinessGateItem[];
}

export interface OfflineHardeningResult {
  storyboardCreatedShots: number;
  visualReadySlots: number;
  shotQaRepairedCount: number;
  gate: CommercialReadinessGate;
}

function itemStatus(score: number, blocked: boolean): CommercialReadinessGateItem["status"] {
  if (blocked) return "BLOCKED";
  if (score >= 85) return "PASSED";
  return "WARNING";
}

export function buildCommercialReadinessGate(params: {
  episodes: number;
  workbenchProgress: number;
  assetScore: number;
  visualScore: number;
  visualBlockers: number;
  shotQaScore: number;
  shotQaBlockers: number;
  deliveryReady: boolean;
  deliveryBlockers: number;
  estimatedSpendCents: number;
  suggestedQuoteCents: number;
}): CommercialReadinessGate {
  const marginReady = params.suggestedQuoteCents > params.estimatedSpendCents * 2;
  const items: CommercialReadinessGateItem[] = [
    {
      id: "episodes",
      label: "项目结构",
      score: params.episodes > 0 ? 100 : 0,
      status: params.episodes > 0 ? "PASSED" : "BLOCKED",
      detail: params.episodes > 0 ? `已有 ${params.episodes} 集。` : "还没有分集。",
      nextAction: params.episodes > 0 ? "分集结构可用。" : "先导入剧本并生成分集。",
    },
    {
      id: "workflow",
      label: "离线流程",
      score: params.workbenchProgress,
      status: itemStatus(params.workbenchProgress, params.workbenchProgress < 20),
      detail: `整体离线进度 ${params.workbenchProgress}%。`,
      nextAction: params.workbenchProgress >= 85 ? "流程基本可进入真实模型验证。" : "继续离线跑通分镜、关键帧、视频、配音和合片。",
    },
    {
      id: "assets",
      label: "基础资产",
      score: params.assetScore,
      status: itemStatus(params.assetScore, params.assetScore < 40),
      detail: `角色、场景、道具资产就绪度 ${params.assetScore}%。`,
      nextAction: params.assetScore >= 85 ? "基础资产可用。" : "先补角色、服装、场景和道具 Bible。",
    },
    {
      id: "visual-assets",
      label: "标准图资产",
      score: params.visualScore,
      status: itemStatus(params.visualScore, params.visualBlockers > 0),
      detail: `标准图就绪度 ${params.visualScore}%，关键缺口 ${params.visualBlockers} 个。`,
      nextAction: params.visualBlockers === 0 ? "标准图关键位已可用。" : "先生成角色头像、全身、场景空镜和道具单体图。",
    },
    {
      id: "shot-qa",
      label: "镜头 QA",
      score: params.shotQaScore,
      status: itemStatus(params.shotQaScore, params.shotQaBlockers > 0),
      detail: `镜头就绪度 ${params.shotQaScore}%，阻塞项 ${params.shotQaBlockers} 个。`,
      nextAction: params.shotQaBlockers === 0 ? "镜头阻塞项已清理。" : "先一键离线修复缺脚本、缺场景、缺动作的镜头。",
    },
    {
      id: "delivery",
      label: "交付包",
      score: params.deliveryReady ? 100 : Math.max(0, 80 - params.deliveryBlockers * 20),
      status: params.deliveryReady ? "PASSED" : params.deliveryBlockers > 0 ? "BLOCKED" : "WARNING",
      detail: params.deliveryReady ? "交付包可导出。" : `交付包还有 ${params.deliveryBlockers} 个阻塞项。`,
      nextAction: params.deliveryReady ? "可以准备对外交付。" : "先补齐成片、视频、配音和交付清单。",
    },
    {
      id: "business",
      label: "商业报价",
      score: marginReady ? 100 : 60,
      status: marginReady ? "PASSED" : "WARNING",
      detail: `预计成本 ¥${(params.estimatedSpendCents / 100).toFixed(2)}，建议报价 ¥${(params.suggestedQuoteCents / 100).toFixed(2)}。`,
      nextAction: marginReady ? "报价有足够毛利空间。" : "先调高报价或降低真实模型成本。",
    },
  ];

  const hardBlockers = items.filter((item) => item.status === "BLOCKED").length;
  const businessWarnings = items.filter((item) => item.id === "business" && item.status !== "PASSED").length;
  const score = Math.round(items.reduce((sum, item) => sum + item.score, 0) / items.length);
  const paidModelAllowed = hardBlockers === 0 && businessWarnings === 0 && score >= 85;

  return {
    score,
    paidModelAllowed,
    status: paidModelAllowed ? "READY_FOR_PAID_MODEL" : hardBlockers > 0 ? "BLOCKED" : "OFFLINE_HARDENING_NEEDED",
    nextAction: paidModelAllowed
      ? "可以小批量接入真实付费模型验证，先限制单集和单镜头预算。"
      : hardBlockers > 0
        ? "先执行离线加固，清掉分集、资产、标准图、镜头和交付阻塞项。"
        : "继续离线优化到 85 分以上，再开启真实模型验证。",
    estimatedCredits: centsToCredits(params.estimatedSpendCents),
    suggestedCredits: centsToCredits(params.suggestedQuoteCents),
    items,
  };
}

export async function loadCommercialReadinessGate(projectId: string, userId: string): Promise<CommercialReadinessGate | null> {
  const [workbench, visualAssets, shotQa, delivery] = await Promise.all([
    loadProjectWorkbench(projectId, userId),
    loadVisualAssetLibrary(projectId),
    loadProjectShotQa(projectId),
    loadProjectDeliveryManifest(projectId, userId),
  ]);
  if (!workbench || !delivery) return null;

  return buildCommercialReadinessGate({
    episodes: workbench.stats.totalEpisodes,
    workbenchProgress: workbench.stats.averageProgressPercent,
    assetScore: workbench.assetReadiness.score,
    visualScore: visualAssets.summary.readinessScore,
    visualBlockers: visualAssets.summary.blockerSlots,
    shotQaScore: shotQa.summary.averageReadinessScore,
    shotQaBlockers: shotQa.summary.blockers,
    deliveryReady: delivery.summary.exportReady,
    deliveryBlockers: delivery.summary.blockers,
    estimatedSpendCents: workbench.commercialForecast.estimatedRealSpendCents,
    suggestedQuoteCents: workbench.commercialForecast.suggestedQuoteCents,
  });
}

export async function runOfflineHardening(projectId: string, userId: string): Promise<OfflineHardeningResult | null> {
  const storyboard = await autofixStoryboard(projectId);
  const visual = await generateMockVisualAssets(projectId);
  const shotRepair = await repairProjectShotQa(projectId);
  const gate = await loadCommercialReadinessGate(projectId, userId);
  if (!gate) return null;

  return {
    storyboardCreatedShots: storyboard.createdShots,
    visualReadySlots: visual.summary.readySlots,
    shotQaRepairedCount: shotRepair.repairedCount,
    gate,
  };
}
