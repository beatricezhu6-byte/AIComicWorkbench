import { describe, expect, it } from "vitest";
import { buildDeliveryChecklist, buildDeliverySummary, type DeliveryEpisodeCard } from "./project-delivery";

const project = {
  id: "project1",
  title: "测试项目",
  status: "draft" as const,
  finalVideoUrl: null,
};

function episode(overrides: Partial<DeliveryEpisodeCard> = {}): DeliveryEpisodeCard {
  return {
    id: "ep1",
    title: "第一集",
    sequence: 1,
    deliveryStatus: "DELIVERABLE",
    progressPercent: 100,
    finalVideoUrl: "/uploads/final.mp4",
    shotCount: 6,
    totalSeconds: 36,
    videoReadyCount: 6,
    frameReadyCount: 6,
    dialogueCount: 4,
    voicedDialogueCount: 4,
    assetCount: 18,
    readyAssetCount: 18,
    blockers: 0,
    warnings: 0,
    nextAction: "可以交付。",
    ...overrides,
  };
}

describe("buildDeliverySummary", () => {
  it("marks complete episodes as export ready", () => {
    const summary = buildDeliverySummary(project, [episode()]);

    expect(summary.exportReady).toBe(true);
    expect(summary.deliverableEpisodes).toBe(1);
    expect(summary.readyVideos).toBe(6);
    expect(summary.nextAction).toContain("交付包");
  });

  it("fails closed when blockers remain", () => {
    const summary = buildDeliverySummary(project, [
      episode({
        deliveryStatus: "BLOCKED",
        progressPercent: 70,
        blockers: 2,
        videoReadyCount: 4,
      }),
    ]);

    expect(summary.exportReady).toBe(false);
    expect(summary.blockers).toBe(2);
    expect(summary.nextAction).toContain("阻塞项");
  });
});

describe("buildDeliveryChecklist", () => {
  it("shows missing videos and voices as not passed", () => {
    const summary = buildDeliverySummary(project, [
      episode({
        videoReadyCount: 3,
        voicedDialogueCount: 1,
        blockers: 0,
        warnings: 2,
      }),
    ]);
    const checklist = buildDeliveryChecklist(summary);

    expect(checklist.find((item) => item.id === "videos")?.passed).toBe(false);
    expect(checklist.find((item) => item.id === "voice")?.passed).toBe(false);
    expect(checklist.find((item) => item.id === "issues")?.passed).toBe(true);
  });

  it("keeps an empty project not ready", () => {
    const summary = buildDeliverySummary(project, []);
    const checklist = buildDeliveryChecklist(summary);

    expect(summary.exportReady).toBe(false);
    expect(checklist.find((item) => item.id === "episodes")?.passed).toBe(false);
  });
});
