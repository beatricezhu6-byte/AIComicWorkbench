import { describe, expect, it } from "vitest";
import { buildEpisodeAutopilotPlan, type AutopilotSnapshot } from "./autopilot";
import { createEpisodeWorkflowState, failWorkflowStep, markWorkflowDone, startWorkflowStep } from "./state-machine";
import { summarizeEpisodeWorkflow } from "./status";

const readySnapshot: AutopilotSnapshot = {
  hasScript: true,
  characterCount: 1,
  charactersMissingReference: 0,
  shotCount: 1,
  shotsMissingFrames: 0,
  shotsReadyForVideo: 0,
  shotsMissingVideo: 0,
  dialogueCount: 1,
  dialoguesMissingAudio: 0,
};

describe("episode workflow status summary", () => {
  it("marks a blocked episode before script as blocked", () => {
    const workflow = createEpisodeWorkflowState();
    const plan = buildEpisodeAutopilotPlan({ ...readySnapshot, hasScript: false });
    const summary = summarizeEpisodeWorkflow(workflow, plan);

    expect(summary.deliveryStatus).toBe("BLOCKED");
    expect(summary.blockedReason).toContain("no script");
  });

  it("marks an episode with available actions as ready to start", () => {
    const workflow = createEpisodeWorkflowState();
    const plan = buildEpisodeAutopilotPlan({ ...readySnapshot, characterCount: 0 });
    const summary = summarizeEpisodeWorkflow(workflow, plan);

    expect(summary.deliveryStatus).toBe("READY_TO_START");
    expect(summary.nextAction).toContain("No characters");
  });

  it("marks running workflow as in progress", () => {
    const workflow = startWorkflowStep(createEpisodeWorkflowState(), "VIDEO");
    const plan = buildEpisodeAutopilotPlan({ ...readySnapshot, shotsReadyForVideo: 1, shotsMissingVideo: 1 });
    const summary = summarizeEpisodeWorkflow(workflow, plan);

    expect(summary.deliveryStatus).toBe("IN_PROGRESS");
    expect(summary.currentStep).toBe("VIDEO");
  });

  it("marks failed retry exhaustion as needs review", () => {
    const running = startWorkflowStep(createEpisodeWorkflowState(1), "VIDEO_QA");
    const workflow = failWorkflowStep(running, "VIDEO_QA", ["face drift"]);
    const plan = buildEpisodeAutopilotPlan(readySnapshot);
    const summary = summarizeEpisodeWorkflow(workflow, plan);

    expect(summary.deliveryStatus).toBe("NEEDS_REVIEW");
    expect(summary.needsReview[0]).toMatchObject({ step: "VIDEO_QA", issues: ["face drift"] });
  });

  it("marks done workflow as deliverable", () => {
    const workflow = markWorkflowDone(createEpisodeWorkflowState());
    const plan = buildEpisodeAutopilotPlan(readySnapshot);
    const summary = summarizeEpisodeWorkflow(workflow, plan);

    expect(summary.deliveryStatus).toBe("DELIVERABLE");
    expect(summary.progressPercent).toBe(100);
  });
});
