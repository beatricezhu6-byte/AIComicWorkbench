import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/auth/role";
import { estimateOfflineRunCredits, postCreditTransaction } from "@/lib/billing/ledger";
import { getUserIdFromRequest } from "@/lib/get-user-id";
import { loadProjectWorkbench, runEpisodeAutopilot } from "@/lib/episode-workflow";
import type { ProjectWorkbench } from "@/lib/episode-workflow";
import { logUserActivity } from "@/lib/admin/activity";
import { recordModelUsage } from "@/lib/admin/model-usage";

function sanitizeWorkbenchForUser(workbench: ProjectWorkbench): ProjectWorkbench {
  return {
    ...workbench,
    stats: {
      ...workbench.stats,
      estimatedRealSpendCents: 0,
      suggestedQuoteCents: 0,
      expectedGrossProfitCents: 0,
    },
    commercialForecast: {
      ...workbench.commercialForecast,
      estimatedRealSpendCents: 0,
      minimumQuoteCents: 0,
      suggestedQuoteCents: 0,
      expectedGrossProfitCents: 0,
      assumptions: [],
    },
  };
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: projectId } = await params;
  const userId = getUserIdFromRequest(request);
  const workbench = await loadProjectWorkbench(projectId, userId);

  if (!workbench) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json(isAdminRequest(request) ? workbench : sanitizeWorkbenchForUser(workbench));
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: projectId } = await params;
  const userId = getUserIdFromRequest(request);
  const body = await request.json().catch(() => ({})) as Partial<{
    episodeIds: string[];
    continueUntilBlocked: boolean;
  }>;
  const workbench = await loadProjectWorkbench(projectId, userId);

  if (!workbench) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const allowedEpisodeIds = new Set(workbench.episodes.map((episode) => episode.id));
  const selectedEpisodeIds = Array.isArray(body.episodeIds) && body.episodeIds.length > 0
    ? body.episodeIds.filter((episodeId) => allowedEpisodeIds.has(episodeId))
    : workbench.episodes.map((episode) => episode.id);
  const selectedEpisodes = workbench.episodes.filter((episode) => selectedEpisodeIds.includes(episode.id));
  const selectedRiskItems = workbench.reworkQueue.filter((item) => selectedEpisodeIds.includes(item.episodeId)).length;
  const selectedShotCount = selectedEpisodes.reduce((sum, episode) => sum + episode.director.shotCount, 0);
  const selectedDialogueCount = selectedEpisodes.reduce((sum, episode) => sum + episode.director.dialogueCount, 0);
  const chargeCredits = estimateOfflineRunCredits(
    selectedEpisodeIds.length,
    selectedRiskItems,
    selectedShotCount,
    selectedDialogueCount,
  );
  const chargeReason = selectedEpisodeIds.length === workbench.episodes.length
    ? "离线生产验证"
    : "单集离线生产验证";

  await postCreditTransaction({
    userId,
    projectId,
    type: "debit",
    amountCredits: chargeCredits,
    reason: chargeReason,
    metadata: { selectedEpisodeIds, selectedRiskItems },
  });

  await logUserActivity({
    userId,
    projectId,
    type: "workflow.run",
    title: "启动离线生产工作流",
    detail: `${selectedEpisodeIds.length} 集 / ${selectedShotCount} 镜头 / ${chargeCredits} 积分`,
    metadata: {
      selectedEpisodeIds,
      selectedRiskItems,
      selectedShotCount,
      selectedDialogueCount,
      chargeCredits,
    },
  });

  await Promise.all([
    recordModelUsage({
      userId,
      projectId,
      channel: "text",
      provider: "mock",
      modelId: "mock-text",
      operation: "episode_workflow_text_planning",
      status: "planned",
      units: selectedEpisodeIds.length,
      creditsCharged: chargeCredits,
      metadata: { selectedEpisodeIds, selectedShotCount, selectedDialogueCount },
    }),
    recordModelUsage({
      userId,
      projectId,
      channel: "image",
      provider: "mock",
      modelId: "mock-image",
      operation: "episode_workflow_keyframes",
      status: "planned",
      units: selectedShotCount * 2,
      metadata: { selectedEpisodeIds, selectedShotCount },
    }),
    recordModelUsage({
      userId,
      projectId,
      channel: "video",
      provider: "mock",
      modelId: "mock-video",
      operation: "episode_workflow_video",
      status: "planned",
      units: selectedShotCount,
      metadata: { selectedEpisodeIds, selectedShotCount },
    }),
    recordModelUsage({
      userId,
      projectId,
      channel: "tts",
      provider: "mock",
      modelId: "mock-tts",
      operation: "episode_workflow_voice",
      status: "planned",
      units: selectedDialogueCount,
      metadata: { selectedEpisodeIds, selectedDialogueCount },
    }),
  ]);

  try {
    for (const episodeId of selectedEpisodeIds) {
      await runEpisodeAutopilot({
        projectId,
        episodeId,
        userId,
        dryRun: false,
        continueUntilBlocked: body.continueUntilBlocked ?? true,
      });
    }
  } catch (err) {
    await postCreditTransaction({
      userId,
      projectId,
      type: "refund",
      amountCredits: chargeCredits,
      reason: "离线生产失败自动退回",
      metadata: { error: err instanceof Error ? err.message : String(err) },
    });
    await logUserActivity({
      userId,
      projectId,
      type: "workflow.failed",
      title: "生产工作流失败并退款",
      detail: err instanceof Error ? err.message : String(err),
      metadata: { chargeCredits },
    });
    throw err;
  }

  const updated = await loadProjectWorkbench(projectId, userId);
  if (!updated) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(isAdminRequest(request) ? updated : sanitizeWorkbenchForUser(updated));
}
