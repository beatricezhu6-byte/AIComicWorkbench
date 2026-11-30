import { describe, expect, it } from "vitest";
import { buildEpisodeAutopilotPlan, type AutopilotSnapshot } from "./autopilot";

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

describe("episode autopilot planner", () => {
  it("blocks when there is no script", () => {
    const plan = buildEpisodeAutopilotPlan({ ...readySnapshot, hasScript: false, characterCount: 0 });
    expect(plan.blocked).toBe(true);
    expect(plan.actions).toEqual([]);
  });

  it("prioritizes characters before storyboard and media generation", () => {
    const plan = buildEpisodeAutopilotPlan({ ...readySnapshot, characterCount: 0, shotCount: 0 });
    expect(plan.blocked).toBe(false);
    expect(plan.actions[0]).toMatchObject({ type: "character_extract", count: 1 });
  });

  it("plans frame generation before video generation", () => {
    const plan = buildEpisodeAutopilotPlan({
      ...readySnapshot,
      shotCount: 3,
      shotsMissingFrames: 2,
      shotsReadyForVideo: 1,
      shotsMissingVideo: 3,
    });
    expect(plan.actions[0]).toMatchObject({ type: "frame_generate", count: 2 });
  });

  it("plans assembly when every shot has video", () => {
    const plan = buildEpisodeAutopilotPlan(readySnapshot);
    expect(plan.actions[0]).toMatchObject({ type: "video_assemble", count: 1 });
  });
});
