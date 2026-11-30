import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { episodes, projects } from "@/lib/db/schema";
import { getUserIdFromRequest } from "@/lib/get-user-id";
import {
  getEpisodeWorkflowState,
  runEpisodeAutopilot,
  summarizeEpisodeWorkflow,
} from "@/lib/episode-workflow";
import type { ModelConfigPayload } from "@/lib/ai/provider-factory";

async function assertAccess(projectId: string, episodeId: string, userId: string) {
  const [project] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)));

  if (!project) return { ok: false as const, response: NextResponse.json({ error: "Not found" }, { status: 404 }) };

  const [episode] = await db
    .select({ id: episodes.id })
    .from(episodes)
    .where(and(eq(episodes.id, episodeId), eq(episodes.projectId, projectId)));

  if (!episode) return { ok: false as const, response: NextResponse.json({ error: "Episode not found" }, { status: 404 }) };

  return { ok: true as const };
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; episodeId: string }> },
) {
  const { id: projectId, episodeId } = await params;
  const userId = getUserIdFromRequest(request);
  const access = await assertAccess(projectId, episodeId, userId);
  if (!access.ok) return access.response;

  const [workflowState, plan] = await Promise.all([
    getEpisodeWorkflowState(episodeId),
    runEpisodeAutopilot({ projectId, episodeId, userId, dryRun: true }),
  ]);
  const summary = summarizeEpisodeWorkflow(workflowState, plan);

  return NextResponse.json({ workflowState, plan, summary });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; episodeId: string }> },
) {
  const { id: projectId, episodeId } = await params;
  const userId = getUserIdFromRequest(request);
  const access = await assertAccess(projectId, episodeId, userId);
  if (!access.ok) return access.response;

  const body = await request.json().catch(() => ({})) as {
    dryRun?: boolean;
    continueUntilBlocked?: boolean;
    modelConfig?: ModelConfigPayload;
  };

  const plan = await runEpisodeAutopilot({
    projectId,
    episodeId,
    userId,
    dryRun: body.dryRun ?? true,
    continueUntilBlocked: body.continueUntilBlocked ?? true,
    modelConfig: body.modelConfig,
  });
  const workflowState = await getEpisodeWorkflowState(episodeId);
  const summary = summarizeEpisodeWorkflow(workflowState, plan);

  return NextResponse.json({ workflowState, plan, summary });
}
