import { dequeueTask, completeTask, failTask } from "./queue";
import type { TaskHandlerMap, Task } from "./types";
import {
  failEpisodeWorkflowStep,
  getWorkflowStepForTask,
  passEpisodeWorkflowStep,
  runEpisodeAutopilot,
  startEpisodeWorkflowStep,
} from "@/lib/episode-workflow";

const POLL_INTERVAL_MS = 2000;

let isRunning = false;
let handlers: TaskHandlerMap = {};

export function registerHandlers(newHandlers: TaskHandlerMap) {
  handlers = { ...handlers, ...newHandlers };
}

export async function processTask(task: Task) {
  const handler = task.type ? handlers[task.type] : undefined;
  if (!handler) {
    await failTask(task.id, `No handler registered for task type: ${task.type}`);
    return;
  }

  const workflowStep = getWorkflowStepForTask(task.type);
  if (task.episodeId && workflowStep) {
    try {
      await startEpisodeWorkflowStep(task.episodeId, workflowStep);
    } catch (err) {
      console.warn("[TaskWorker] Episode workflow start skipped:", err);
    }
  }

  try {
    const result = await handler(task);
    await completeTask(task.id, result);
    if (task.episodeId && workflowStep) {
      try {
        await passEpisodeWorkflowStep(task.episodeId, workflowStep);
        if (task.type === "video_assemble") {
          await passEpisodeWorkflowStep(task.episodeId, "FINAL_QA");
          await passEpisodeWorkflowStep(task.episodeId, "DONE");
        }
      } catch (err) {
        console.warn("[TaskWorker] Episode workflow pass skipped:", err);
      }
    }
    const payload = task.payload as { projectId?: string; userId?: string; autopilotContinue?: boolean } | null;
    if (task.episodeId && task.projectId && payload?.autopilotContinue) {
      try {
        await runEpisodeAutopilot({
          projectId: task.projectId,
          episodeId: task.episodeId,
          userId: payload.userId,
          dryRun: false,
          continueUntilBlocked: true,
        });
      } catch (err) {
        console.warn("[TaskWorker] Episode autopilot advance skipped:", err);
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await failTask(task.id, message);
    if (task.episodeId && workflowStep) {
      try {
        await failEpisodeWorkflowStep(task.episodeId, workflowStep, [message]);
      } catch (workflowErr) {
        console.warn("[TaskWorker] Episode workflow fail skipped:", workflowErr);
      }
    }
  }
}

async function poll() {
  if (!isRunning) return;

  try {
    const task = await dequeueTask();
    if (task) {
      await processTask(task);
    }
  } catch (err) {
    console.error("[TaskWorker] Poll error:", err);
  }

  if (isRunning) {
    setTimeout(poll, POLL_INTERVAL_MS);
  }
}

export function startWorker() {
  if (isRunning) return;
  isRunning = true;
  console.log("[TaskWorker] Started polling every", POLL_INTERVAL_MS, "ms");
  poll();
}

export function stopWorker() {
  isRunning = false;
  console.log("[TaskWorker] Stopped");
}
