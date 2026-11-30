import type { AutopilotPlan } from "./autopilot";
import {
  EPISODE_WORKFLOW_STEPS,
  type EpisodeWorkflowState,
  type EpisodeWorkflowStatus,
  type EpisodeWorkflowStep,
} from "./state-machine";

export type EpisodeDeliveryStatus =
  | "READY_TO_START"
  | "IN_PROGRESS"
  | "WAITING_ON_QUEUE"
  | "NEEDS_REVIEW"
  | "BLOCKED"
  | "DELIVERABLE";

export interface EpisodeWorkflowSummary {
  deliveryStatus: EpisodeDeliveryStatus;
  progressPercent: number;
  currentStep: EpisodeWorkflowStep;
  nextAction?: string;
  blockedReason?: string;
  needsReview: Array<{ step: EpisodeWorkflowStep; issues: string[] }>;
  counts: Record<EpisodeWorkflowStatus, number>;
}

function countStatuses(workflowState: EpisodeWorkflowState): Record<EpisodeWorkflowStatus, number> {
  return EPISODE_WORKFLOW_STEPS.reduce((counts, step) => {
    const status = workflowState[step].status;
    counts[status] += 1;
    return counts;
  }, {
    PENDING: 0,
    RUNNING: 0,
    PASSED: 0,
    FAILED: 0,
    RETRYING: 0,
    NEEDS_REVIEW: 0,
  } as Record<EpisodeWorkflowStatus, number>);
}

function findCurrentStep(workflowState: EpisodeWorkflowState): EpisodeWorkflowStep {
  return (
    EPISODE_WORKFLOW_STEPS.find((step) =>
      ["NEEDS_REVIEW", "FAILED", "RETRYING", "RUNNING"].includes(workflowState[step].status),
    ) ??
    EPISODE_WORKFLOW_STEPS.find((step) => workflowState[step].status === "PENDING") ??
    "DONE"
  );
}

export function summarizeEpisodeWorkflow(
  workflowState: EpisodeWorkflowState,
  plan: AutopilotPlan,
): EpisodeWorkflowSummary {
  const counts = countStatuses(workflowState);
  const needsReview = EPISODE_WORKFLOW_STEPS
    .filter((step) => workflowState[step].status === "NEEDS_REVIEW")
    .map((step) => ({ step, issues: workflowState[step].issues }));
  const passedCount = counts.PASSED;
  const progressPercent = Math.round((passedCount / EPISODE_WORKFLOW_STEPS.length) * 100);
  const currentStep = findCurrentStep(workflowState);

  if (needsReview.length > 0) {
    return {
      deliveryStatus: "NEEDS_REVIEW",
      progressPercent,
      currentStep,
      blockedReason: needsReview[0].issues[0] ?? "Manual review required.",
      needsReview,
      counts,
    };
  }

  if (plan.blocked) {
    return {
      deliveryStatus: "BLOCKED",
      progressPercent,
      currentStep,
      blockedReason: plan.reason,
      needsReview,
      counts,
    };
  }

  if (workflowState.DONE.status === "PASSED") {
    return {
      deliveryStatus: "DELIVERABLE",
      progressPercent: 100,
      currentStep: "DONE",
      nextAction: "Deliver final episode package.",
      needsReview,
      counts,
    };
  }

  if (plan.actions.length > 0) {
    return {
      deliveryStatus: counts.RUNNING > 0 || counts.RETRYING > 0 ? "IN_PROGRESS" : "READY_TO_START",
      progressPercent,
      currentStep,
      nextAction: plan.actions[0].reason,
      needsReview,
      counts,
    };
  }

  return {
    deliveryStatus: "WAITING_ON_QUEUE",
    progressPercent,
    currentStep,
    nextAction: "Existing queued or running tasks must finish first.",
    needsReview,
    counts,
  };
}
