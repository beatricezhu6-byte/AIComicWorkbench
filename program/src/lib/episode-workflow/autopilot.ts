import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { characters, dialogues, episodes, shotAssets, shots, tasks } from "@/lib/db/schema";
import { enqueueTask } from "@/lib/task-queue/queue";
import type { ModelConfigPayload } from "@/lib/ai/provider-factory";
import type { TaskType } from "@/lib/task-queue/types";
import { ensureEpisodeWorkflowState } from "./store";

export type AutopilotActionType =
  | "character_extract"
  | "character_image"
  | "shot_split"
  | "frame_generate"
  | "video_generate"
  | "voice_generate"
  | "video_assemble";

export interface AutopilotAction {
  type: AutopilotActionType;
  reason: string;
  count: number;
}

export interface AutopilotSnapshot {
  hasScript: boolean;
  characterCount: number;
  charactersMissingReference: number;
  shotCount: number;
  shotsMissingFrames: number;
  shotsReadyForVideo: number;
  shotsMissingVideo: number;
  dialogueCount: number;
  dialoguesMissingAudio: number;
}

export interface AutopilotPlan {
  mode: "DRY_RUN" | "ENQUEUE";
  blocked: boolean;
  reason?: string;
  actions: AutopilotAction[];
  snapshot: AutopilotSnapshot;
}

export interface RunEpisodeAutopilotInput {
  projectId: string;
  episodeId: string;
  userId?: string;
  dryRun?: boolean;
  continueUntilBlocked?: boolean;
  modelConfig?: ModelConfigPayload;
}

const MOCK_MODEL_CONFIG = {
  text: { protocol: "mock", baseUrl: "", apiKey: "", modelId: "mock-text" },
  image: { protocol: "mock", baseUrl: "", apiKey: "", modelId: "mock-image" },
  video: { protocol: "mock", baseUrl: "", apiKey: "", modelId: "mock-video" },
  voice: { protocol: "mock", baseUrl: "", apiKey: "", modelId: "mock-tts" },
} as ModelConfigPayload & { voice: { protocol: string; baseUrl: string; apiKey: string; modelId: string } };

export function buildEpisodeAutopilotPlan(
  snapshot: AutopilotSnapshot,
  mode: "DRY_RUN" | "ENQUEUE" = "DRY_RUN",
  openTaskTypes: TaskType[] = [],
): AutopilotPlan {
  const actions: AutopilotAction[] = [];
  const hasOpenTask = (type: AutopilotActionType) => openTaskTypes.includes(type);

  if (!snapshot.hasScript) {
    return {
      mode,
      blocked: true,
      reason: "Episode has no script. Add or import script text before autopilot can run.",
      actions,
      snapshot,
    };
  }

  if (snapshot.characterCount === 0) {
    if (!hasOpenTask("character_extract")) {
      actions.push({ type: "character_extract", reason: "No characters found for this episode.", count: 1 });
    }
    return { mode, blocked: false, actions, snapshot };
  }

  if (snapshot.charactersMissingReference > 0) {
    if (!hasOpenTask("character_image")) {
      actions.push({
        type: "character_image",
        reason: "Some characters do not have locked reference images.",
        count: snapshot.charactersMissingReference,
      });
    }
    return { mode, blocked: false, actions, snapshot };
  }

  if (snapshot.shotCount === 0) {
    if (!hasOpenTask("shot_split")) {
      actions.push({ type: "shot_split", reason: "No storyboard shots exist yet.", count: 1 });
    }
    return { mode, blocked: false, actions, snapshot };
  }

  if (snapshot.shotsMissingFrames > 0) {
    if (!hasOpenTask("frame_generate")) {
      actions.push({
        type: "frame_generate",
        reason: "Some storyboard shots are missing first/last frame assets.",
        count: snapshot.shotsMissingFrames,
      });
    }
    return { mode, blocked: false, actions, snapshot };
  }

  if (snapshot.shotsReadyForVideo > 0 && snapshot.shotsMissingVideo > 0) {
    if (!hasOpenTask("video_generate")) {
      actions.push({
        type: "video_generate",
        reason: "Some framed shots are ready for video generation.",
        count: snapshot.shotsReadyForVideo,
      });
    }
    return { mode, blocked: false, actions, snapshot };
  }

  if (snapshot.dialoguesMissingAudio > 0) {
    if (!hasOpenTask("voice_generate")) {
      actions.push({
        type: "voice_generate",
        reason: "Some dialogue lines are missing offline voice assets.",
        count: snapshot.dialoguesMissingAudio,
      });
    }
    return { mode, blocked: false, actions, snapshot };
  }

  if (snapshot.shotCount > 0 && snapshot.shotsMissingVideo === 0) {
    if (!hasOpenTask("video_assemble")) {
      actions.push({ type: "video_assemble", reason: "All shot videos are ready for final assembly.", count: 1 });
    }
  }

  return { mode, blocked: false, actions, snapshot };
}

export async function getOpenTaskTypes(episodeId: string): Promise<TaskType[]> {
  const openTasks = await db
    .select({ type: tasks.type })
    .from(tasks)
    .where(and(eq(tasks.episodeId, episodeId), inArray(tasks.status, ["pending", "running"])));

  return openTasks
    .filter((task) => task.type)
    .map((task) => task.type);
}

export async function loadEpisodeAutopilotSnapshot(projectId: string, episodeId: string): Promise<{
  snapshot: AutopilotSnapshot;
  episodeScript: string;
  characterIdsMissingReference: string[];
  shotIdsMissingFrames: string[];
  shotIdsReadyForVideo: string[];
}> {
  const [episode] = await db
    .select({ script: episodes.script, idea: episodes.idea })
    .from(episodes)
    .where(eq(episodes.id, episodeId));
  if (!episode) throw new Error("Episode not found");

  const episodeCharacters = await db
    .select()
    .from(characters)
    .where(eq(characters.episodeId, episodeId));

  const missingReference = episodeCharacters.filter((character) => !character.referenceImage);

  const episodeShots = await db
    .select()
    .from(shots)
    .where(eq(shots.episodeId, episodeId))
    .orderBy(asc(shots.sequence));

  const assetRows = episodeShots.length
    ? await db
      .select()
      .from(shotAssets)
      .where(inArray(shotAssets.shotId, episodeShots.map((shot) => shot.id)))
    : [];

  const assetsByShot = new Map<string, typeof assetRows>();
  for (const asset of assetRows) {
    if (!assetsByShot.has(asset.shotId)) assetsByShot.set(asset.shotId, []);
    assetsByShot.get(asset.shotId)!.push(asset);
  }

  const shotIdsMissingFrames: string[] = [];
  const shotIdsMissingVideo: string[] = [];
  const shotIdsReadyForVideo: string[] = [];
  for (const shot of episodeShots) {
    const assets = assetsByShot.get(shot.id) ?? [];
    const hasFirstFrame = assets.some((asset) => asset.type === "first_frame" && asset.status === "completed" && asset.fileUrl);
    const hasLastFrame = assets.some((asset) => asset.type === "last_frame" && asset.status === "completed" && asset.fileUrl);
    const hasVideo = assets.some((asset) => (asset.type === "keyframe_video" || asset.type === "reference_video") && asset.status === "completed" && asset.fileUrl);

    if (!hasFirstFrame || !hasLastFrame) shotIdsMissingFrames.push(shot.id);
    if (!hasVideo) shotIdsMissingVideo.push(shot.id);
    if (hasFirstFrame && hasLastFrame && !hasVideo) shotIdsReadyForVideo.push(shot.id);
  }

  const dialogueRows = episodeShots.length
    ? await db
      .select()
      .from(dialogues)
      .where(inArray(dialogues.shotId, episodeShots.map((shot) => shot.id)))
    : [];

  return {
    snapshot: {
      hasScript: Boolean((episode.script || episode.idea || "").trim()),
      characterCount: episodeCharacters.length,
      charactersMissingReference: missingReference.length,
      shotCount: episodeShots.length,
      shotsMissingFrames: shotIdsMissingFrames.length,
      shotsReadyForVideo: shotIdsReadyForVideo.length,
      shotsMissingVideo: shotIdsMissingVideo.length,
      dialogueCount: dialogueRows.length,
      dialoguesMissingAudio: dialogueRows.filter((dialogue) => !dialogue.audioUrl).length,
    },
    episodeScript: episode.script || episode.idea || "",
    characterIdsMissingReference: missingReference.map((character) => character.id),
    shotIdsMissingFrames,
    shotIdsReadyForVideo,
  };
}

export async function runEpisodeAutopilot(input: RunEpisodeAutopilotInput): Promise<AutopilotPlan> {
  await ensureEpisodeWorkflowState(input.episodeId);

  const loaded = await loadEpisodeAutopilotSnapshot(input.projectId, input.episodeId);
  const openTaskTypes = await getOpenTaskTypes(input.episodeId);
  const dryRun = input.dryRun ?? true;
  const plan = buildEpisodeAutopilotPlan(loaded.snapshot, dryRun ? "DRY_RUN" : "ENQUEUE", openTaskTypes);
  if (dryRun || plan.blocked || plan.actions.length === 0) return plan;

  const modelConfig = input.modelConfig ?? MOCK_MODEL_CONFIG;
  for (const action of plan.actions) {
    if (action.type === "character_extract") {
      await enqueueTask({
        type: "character_extract",
        projectId: input.projectId,
        episodeId: input.episodeId,
        payload: {
          projectId: input.projectId,
          episodeId: input.episodeId,
          screenplay: loaded.episodeScript,
          modelConfig,
          userId: input.userId,
          autopilotContinue: input.continueUntilBlocked ?? true,
        },
      });
    }

    if (action.type === "character_image") {
      for (const characterId of loaded.characterIdsMissingReference) {
        await enqueueTask({
          type: "character_image",
          projectId: input.projectId,
          episodeId: input.episodeId,
          payload: { characterId, modelConfig, autopilotContinue: input.continueUntilBlocked ?? true },
        });
      }
    }

    if (action.type === "shot_split") {
      await enqueueTask({
        type: "shot_split",
        projectId: input.projectId,
        episodeId: input.episodeId,
        payload: {
          projectId: input.projectId,
          episodeId: input.episodeId,
          screenplay: loaded.episodeScript,
          modelConfig,
          userId: input.userId,
          autopilotContinue: input.continueUntilBlocked ?? true,
        },
      });
    }

    if (action.type === "frame_generate") {
      for (const shotId of loaded.shotIdsMissingFrames) {
        await enqueueTask({
          type: "frame_generate",
          projectId: input.projectId,
          episodeId: input.episodeId,
          payload: { projectId: input.projectId, shotId, modelConfig, userId: input.userId, autopilotContinue: input.continueUntilBlocked ?? true },
        });
      }
    }

    if (action.type === "video_generate") {
      for (const shotId of loaded.shotIdsReadyForVideo) {
        await enqueueTask({
          type: "video_generate",
          projectId: input.projectId,
          episodeId: input.episodeId,
          payload: { projectId: input.projectId, shotId, modelConfig, userId: input.userId, autopilotContinue: input.continueUntilBlocked ?? true },
        });
      }
    }

    if (action.type === "voice_generate") {
      await enqueueTask({
        type: "voice_generate",
        projectId: input.projectId,
        episodeId: input.episodeId,
        payload: { projectId: input.projectId, episodeId: input.episodeId, modelConfig, userId: input.userId, autopilotContinue: input.continueUntilBlocked ?? true },
      });
    }

    if (action.type === "video_assemble") {
      await enqueueTask({
        type: "video_assemble",
        projectId: input.projectId,
        episodeId: input.episodeId,
        payload: { projectId: input.projectId, autopilotContinue: false },
      });
    }
  }

  return plan;
}
