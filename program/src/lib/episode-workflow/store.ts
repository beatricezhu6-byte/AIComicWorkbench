import { db } from "@/lib/db";
import { episodes } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import {
  createEpisodeWorkflowState,
  failWorkflowStep,
  passWorkflowStep,
  startWorkflowStep,
  type EpisodeWorkflowState,
  type EpisodeWorkflowStep,
} from "./state-machine";

function parseWorkflowState(raw: string | null | undefined): EpisodeWorkflowState {
  if (!raw) return createEpisodeWorkflowState();

  try {
    return JSON.parse(raw) as EpisodeWorkflowState;
  } catch {
    return createEpisodeWorkflowState();
  }
}

export async function getEpisodeWorkflowState(episodeId: string): Promise<EpisodeWorkflowState> {
  const [episode] = await db
    .select({ workflowState: episodes.workflowState })
    .from(episodes)
    .where(eq(episodes.id, episodeId));

  if (!episode) throw new Error("Episode not found");
  return parseWorkflowState(episode.workflowState);
}

export async function saveEpisodeWorkflowState(
  episodeId: string,
  state: EpisodeWorkflowState,
): Promise<EpisodeWorkflowState> {
  await db
    .update(episodes)
    .set({ workflowState: JSON.stringify(state), updatedAt: new Date() })
    .where(eq(episodes.id, episodeId));
  return state;
}

export async function ensureEpisodeWorkflowState(episodeId: string): Promise<EpisodeWorkflowState> {
  const state = await getEpisodeWorkflowState(episodeId);
  return saveEpisodeWorkflowState(episodeId, state);
}

export async function startEpisodeWorkflowStep(
  episodeId: string,
  step: EpisodeWorkflowStep,
): Promise<EpisodeWorkflowState> {
  const state = await getEpisodeWorkflowState(episodeId);
  return saveEpisodeWorkflowState(episodeId, startWorkflowStep(state, step));
}

export async function passEpisodeWorkflowStep(
  episodeId: string,
  step: EpisodeWorkflowStep,
): Promise<EpisodeWorkflowState> {
  const state = await getEpisodeWorkflowState(episodeId);
  return saveEpisodeWorkflowState(episodeId, passWorkflowStep(state, step));
}

export async function failEpisodeWorkflowStep(
  episodeId: string,
  step: EpisodeWorkflowStep,
  issues: string[],
): Promise<EpisodeWorkflowState> {
  const state = await getEpisodeWorkflowState(episodeId);
  return saveEpisodeWorkflowState(episodeId, failWorkflowStep(state, step, issues));
}
