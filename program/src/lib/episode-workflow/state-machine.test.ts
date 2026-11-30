import { describe, expect, it } from "vitest";
import {
  EPISODE_WORKFLOW_STEPS,
  createEpisodeWorkflowState,
  failWorkflowStep,
  getNextWorkflowStep,
  passWorkflowStep,
  startWorkflowStep,
} from "./state-machine";

describe("episode workflow state machine", () => {
  it("contains the full zero-cost validation workflow", () => {
    expect(EPISODE_WORKFLOW_STEPS).toEqual([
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
    ]);
  });

  it("moves through pending, running, passed, retrying, and needs review states", () => {
    const initial = createEpisodeWorkflowState(2);
    expect(initial.SCRIPT.status).toBe("PENDING");

    const running = startWorkflowStep(initial, "SCRIPT");
    expect(running.SCRIPT.status).toBe("RUNNING");
    expect(running.SCRIPT.attempts).toBe(1);

    const passed = passWorkflowStep(running, "SCRIPT");
    expect(passed.SCRIPT.status).toBe("PASSED");
    expect(passed.SCRIPT_QA.status).toBe("RUNNING");

    const retrying = failWorkflowStep(running, "SCRIPT", ["too short"]);
    expect(retrying.SCRIPT.status).toBe("RETRYING");

    const secondAttempt = startWorkflowStep(retrying, "SCRIPT");
    const needsReview = failWorkflowStep(secondAttempt, "SCRIPT", ["still too short"]);
    expect(needsReview.SCRIPT.status).toBe("NEEDS_REVIEW");
    expect(needsReview.SCRIPT.issues).toEqual(["still too short"]);
  });

  it("returns the next workflow step", () => {
    expect(getNextWorkflowStep("SCRIPT")).toBe("SCRIPT_QA");
    expect(getNextWorkflowStep("DONE")).toBeNull();
  });
});
