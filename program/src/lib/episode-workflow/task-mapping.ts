import type { TaskType } from "@/lib/task-queue";
import type { EpisodeWorkflowStep } from "./state-machine";

const TASK_STEP_MAP: Partial<Record<NonNullable<TaskType>, EpisodeWorkflowStep>> = {
  script_outline: "SCRIPT",
  script_parse: "SCRIPT",
  character_extract: "ASSETS",
  character_image: "ASSETS",
  shot_split: "STORYBOARD",
  frame_generate: "FRAME",
  video_generate: "VIDEO",
  voice_generate: "VOICE",
  video_assemble: "ASSEMBLE",
};

export function getWorkflowStepForTask(type: TaskType | null): EpisodeWorkflowStep | null {
  if (!type) return null;
  return TASK_STEP_MAP[type] ?? null;
}
