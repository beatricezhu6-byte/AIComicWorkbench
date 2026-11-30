import { describe, expect, it } from "vitest";
import { estimateOfflineRunCredits, getBillingRule } from "./rules";

describe("billing rules", () => {
  it("exposes granular user-visible production rules", () => {
    expect(getBillingRule("video")).toMatchObject({
      label: "视频生成",
      unit: "每个镜头",
      credits: 6,
    });
  });

  it("estimates by storyboard, video, voice, and rework risk", () => {
    expect(estimateOfflineRunCredits({
      episodeCount: 2,
      shotCount: 5,
      dialogueCount: 4,
      riskItems: 3,
    })).toBe(60);
  });
});
