import { and, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { ensureCreditAccount, estimateOfflineRunCredits } from "@/lib/billing/ledger";
import { loadProjectDeliveryManifest } from "@/lib/delivery/project-delivery";
import { loadProjectWorkbench } from "@/lib/episode-workflow";
import { reworkRequests } from "@/lib/db/schema";

function buildOrderStatus(params: {
  hasScript: boolean;
  balanceCredits: number;
  estimatedStartCredits: number;
  progressPercent: number;
  exportReady: boolean;
  hasOpenRework: boolean;
}) {
  if (!params.hasScript) {
    return { code: "WAITING_SCRIPT", label: "待上传剧本", description: "上传剧本后可进入制作。" };
  }
  if (params.balanceCredits < params.estimatedStartCredits) {
    return { code: "WAITING_CREDITS", label: "待补充积分", description: "积分足够后即可开始制作。" };
  }
  if (params.hasOpenRework) {
    return { code: "REWORK_REQUESTED", label: "修改处理中", description: "修改需求已提交，等待复核。" };
  }
  if (params.exportReady) {
    return { code: "DELIVERED", label: "已交付", description: "成片交付包已可下载。" };
  }
  if (params.progressPercent > 0) {
    return { code: "IN_PRODUCTION", label: "制作中", description: "系统正在推进制作流程。" };
  }
  return { code: "READY_TO_START", label: "待开始制作", description: "积分已满足，可以开始制作。" };
}

export async function loadCustomerProject(projectId: string, userId: string) {
  const [account, workbench, delivery, requests] = await Promise.all([
    ensureCreditAccount(userId),
    loadProjectWorkbench(projectId, userId),
    loadProjectDeliveryManifest(projectId, userId),
    db
      .select()
      .from(reworkRequests)
      .where(and(eq(reworkRequests.projectId, projectId), eq(reworkRequests.userId, userId)))
      .orderBy(desc(reworkRequests.createdAt))
      .limit(10),
  ]);
  if (!workbench || !delivery) return null;

  const estimatedStartCredits = estimateOfflineRunCredits(
    Math.max(1, workbench.stats.totalEpisodes),
    workbench.reworkQueue.length,
    workbench.stats.totalShots,
    workbench.episodes.reduce((sum, episode) => sum + episode.director.dialogueCount, 0),
  );
  const canStart = workbench.stats.totalEpisodes > 0 && account.balanceCredits >= estimatedStartCredits;
  // A pasted/uploaded script is already present even before import creates episodes.
  const hasScript = Boolean(workbench.project.script?.trim()) || workbench.project.status !== "draft" || workbench.stats.totalEpisodes > 0;
  const order = buildOrderStatus({
    hasScript,
    balanceCredits: account.balanceCredits,
    estimatedStartCredits,
    progressPercent: workbench.stats.averageProgressPercent,
    exportReady: delivery.summary.exportReady,
    hasOpenRework: requests.some((request) => request.status === "open" || request.status === "reviewing"),
  });

  return {
    project: workbench.project,
    account,
    order,
    status: {
      hasScript,
      canStart,
      exportReady: delivery.summary.exportReady,
      progressPercent: workbench.stats.averageProgressPercent,
      deliverableEpisodes: workbench.stats.deliverableEpisodes,
      totalEpisodes: workbench.stats.totalEpisodes,
      nextAction: delivery.summary.nextAction,
    },
    credits: {
      balanceCredits: account.balanceCredits,
      estimatedStartCredits,
      suggestedDeliveryCredits: delivery.credits.suggestedDeliveryCredits,
      estimatedUseCredits: delivery.credits.estimatedUseCredits,
    },
    delivery: {
      readyVideos: delivery.summary.readyVideos,
      totalShots: delivery.summary.totalShots,
      readyAssets: delivery.summary.readyAssets,
      totalAssets: delivery.summary.totalAssets,
      blockers: delivery.summary.blockers,
      warnings: delivery.summary.warnings,
      finalVideoUrl: delivery.project.finalVideoUrl,
    },
    requests: requests.map((request) => ({
      id: request.id,
      message: request.message,
      status: request.status,
      createdAt: request.createdAt,
    })),
  };
}
