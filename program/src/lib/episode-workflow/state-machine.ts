export const EPISODE_WORKFLOW_STEPS = [
  "SCRIPT",
  "SCRIPT_QA",
  "ASSETS",
  "ASSET_QA",
  "STORYBOARD",
  "STORYBOARD_QA",
  "FRAME",
  "FRAME_QA",
  "VIDEO",
  "VIDEO_QA",
  "VOICE",
  "AUDIO_QA",
  "ASSEMBLE",
  "FINAL_QA",
  "DONE",
] as const;

export const EPISODE_WORKFLOW_STATUSES = [
  "PENDING",
  "RUNNING",
  "PASSED",
  "FAILED",
  "RETRYING",
  "NEEDS_REVIEW",
] as const;

export type EpisodeWorkflowStep = (typeof EPISODE_WORKFLOW_STEPS)[number];
export type EpisodeWorkflowStatus = (typeof EPISODE_WORKFLOW_STATUSES)[number];

export interface EpisodeWorkflowStepState {
  step: EpisodeWorkflowStep;
  status: EpisodeWorkflowStatus;
  attempts: number;
  maxRetries: number;
  issues: string[];
  updatedAt: string;
}

export type EpisodeWorkflowState = Record<EpisodeWorkflowStep, EpisodeWorkflowStepState>;

const STEP_INDEX = new Map<EpisodeWorkflowStep, number>(
  EPISODE_WORKFLOW_STEPS.map((step, index) => [step, index]),
);

function nowIso(): string {
  return new Date().toISOString();
}

function cloneState(state: EpisodeWorkflowState): EpisodeWorkflowState {
  return EPISODE_WORKFLOW_STEPS.reduce((nextState, step) => {
    nextState[step] = { ...state[step], issues: [...state[step].issues] };
    return nextState;
  }, {} as EpisodeWorkflowState);
}

export function createEpisodeWorkflowState(maxRetries = 2): EpisodeWorkflowState {
  const timestamp = nowIso();
  return EPISODE_WORKFLOW_STEPS.reduce((state, step) => {
    state[step] = {
      step,
      status: "PENDING",
      attempts: 0,
      maxRetries,
      issues: [],
      updatedAt: timestamp,
    };
    return state;
  }, {} as EpisodeWorkflowState);
}

export function getNextWorkflowStep(step: EpisodeWorkflowStep): EpisodeWorkflowStep | null {
  const index = STEP_INDEX.get(step);
  if (index === undefined || index >= EPISODE_WORKFLOW_STEPS.length - 1) return null;
  return EPISODE_WORKFLOW_STEPS[index + 1];
}

export function startWorkflowStep(
  state: EpisodeWorkflowState,
  step: EpisodeWorkflowStep,
): EpisodeWorkflowState {
  const nextState = cloneState(state);
  const current = nextState[step];
  nextState[step] = {
    ...current,
    status: "RUNNING",
    attempts: current.attempts + 1,
    updatedAt: nowIso(),
  };
  return nextState;
}

export function passWorkflowStep(
  state: EpisodeWorkflowState,
  step: EpisodeWorkflowStep,
): EpisodeWorkflowState {
  const nextState = cloneState(state);
  nextState[step] = {
    ...nextState[step],
    status: "PASSED",
    issues: [],
    updatedAt: nowIso(),
  };

  const nextStep = getNextWorkflowStep(step);
  if (nextStep && nextState[nextStep].status === "PENDING") {
    nextState[nextStep] = {
      ...nextState[nextStep],
      status: "RUNNING",
      attempts: 1,
      updatedAt: nowIso(),
    };
  }

  return nextState;
}

export function failWorkflowStep(
  state: EpisodeWorkflowState,
  step: EpisodeWorkflowStep,
  issues: string[],
): EpisodeWorkflowState {
  const nextState = cloneState(state);
  const current = nextState[step];
  const canRetry = current.attempts < current.maxRetries;
  nextState[step] = {
    ...current,
    status: canRetry ? "RETRYING" : "NEEDS_REVIEW",
    issues,
    updatedAt: nowIso(),
  };
  return nextState;
}

export function markWorkflowDone(state: EpisodeWorkflowState): EpisodeWorkflowState {
  const nextState = cloneState(state);
  for (const step of EPISODE_WORKFLOW_STEPS) {
    nextState[step] = {
      ...nextState[step],
      status: "PASSED",
      issues: [],
      updatedAt: nowIso(),
    };
  }
  return nextState;
}
