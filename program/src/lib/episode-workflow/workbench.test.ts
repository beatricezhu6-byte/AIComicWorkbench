import { describe, expect, it } from "vitest";
import {
  buildAssetReadiness,
  buildCommercialForecast,
  buildEpisodeDirectorMetrics,
  buildWorkbenchStats,
} from "./workbench";
import type { EpisodeDeliveryStatus } from "./status";

function row(deliveryStatus: EpisodeDeliveryStatus, progressPercent: number, director?: {
  shotCount: number;
  totalSeconds: number;
  videoReadyCount: number;
  riskCount: number;
  dialogueCount: number;
}) {
  return { summary: { deliveryStatus, progressPercent }, director };
}

describe("buildWorkbenchStats", () => {
  it("summarizes delivery status and progress across episodes", () => {
    const stats = buildWorkbenchStats([
      row("DELIVERABLE", 100),
      row("NEEDS_REVIEW", 60),
      row("BLOCKED", 20),
      row("IN_PROGRESS", 40),
      row("WAITING_ON_QUEUE", 50),
      row("READY_TO_START", 0),
    ]);

    expect(stats).toEqual({
      totalEpisodes: 6,
      deliverableEpisodes: 1,
      needsReviewEpisodes: 1,
      blockedEpisodes: 1,
      inProgressEpisodes: 2,
      readyEpisodes: 1,
      averageProgressPercent: 45,
      mockSpendCents: 0,
      totalShots: 0,
      totalSeconds: 0,
      videoReadyShots: 0,
      reworkItems: 0,
      estimatedRealSpendCents: 660,
      suggestedQuoteCents: 2310,
      expectedGrossProfitCents: 1650,
    });
  });

  it("keeps empty projects at zero", () => {
    expect(buildWorkbenchStats([])).toEqual({
      totalEpisodes: 0,
      deliverableEpisodes: 0,
      needsReviewEpisodes: 0,
      blockedEpisodes: 0,
      inProgressEpisodes: 0,
      readyEpisodes: 0,
      averageProgressPercent: 0,
      mockSpendCents: 0,
      totalShots: 0,
      totalSeconds: 0,
      videoReadyShots: 0,
      reworkItems: 0,
      estimatedRealSpendCents: 0,
      suggestedQuoteCents: 0,
      expectedGrossProfitCents: 0,
    });
  });

  it("includes director production totals in commercial stats", () => {
    const stats = buildWorkbenchStats([
      row("IN_PROGRESS", 50, {
        shotCount: 10,
        totalSeconds: 80,
        videoReadyCount: 4,
        riskCount: 3,
        dialogueCount: 12,
      }),
    ]);

    expect(stats.totalShots).toBe(10);
    expect(stats.totalSeconds).toBe(80);
    expect(stats.videoReadyShots).toBe(4);
    expect(stats.reworkItems).toBe(3);
    expect(stats.estimatedRealSpendCents).toBeGreaterThan(0);
    expect(stats.suggestedQuoteCents).toBeGreaterThan(stats.estimatedRealSpendCents);
  });
});

describe("buildEpisodeDirectorMetrics", () => {
  it("surfaces shot-level blockers and next director action", () => {
    const metrics = buildEpisodeDirectorMetrics({
      episodeId: "ep1",
      shots: [
        {
          id: "shot1",
          projectId: "p1",
          episodeId: "ep1",
          versionId: null,
          sceneId: null,
          sequence: 1,
          prompt: "角色走进房间",
          motionScript: "",
          cameraDirection: "static",
          duration: 5,
          videoScript: null,
          videoPrompt: null,
          transitionIn: "cut",
          transitionOut: "cut",
          compositionGuide: "",
          focalPoint: "",
          depthOfField: "medium",
          soundDesign: "",
          musicCue: "",
          costumeOverrides: "",
          isStale: 0,
          status: "pending",
        },
      ],
      assets: [],
      dialogues: [
        {
          id: "d1",
          shotId: "shot1",
          characterId: "c1",
          text: "我们开始吧",
          audioUrl: null,
          sequence: 1,
          startRatio: "0",
          endRatio: "1",
        },
      ],
    });

    expect(metrics.shotCount).toBe(1);
    expect(metrics.frameReadyCount).toBe(0);
    expect(metrics.riskCount).toBeGreaterThan(0);
    expect(metrics.risks[0]).toMatchObject({ severity: "BLOCKER", reason: "缺少可用于视频的画面资产" });
    expect(metrics.directorAction).toContain("首尾帧");
  });
});

describe("buildCommercialForecast", () => {
  it("keeps suggested quote above estimated model cost", () => {
    const forecast = buildCommercialForecast({
      episodeCount: 2,
      totalShots: 40,
      totalSeconds: 240,
      dialogueCount: 80,
      reworkItems: 5,
    });

    expect(forecast.currency).toBe("CNY");
    expect(forecast.estimatedRealSpendCents).toBeGreaterThan(0);
    expect(forecast.suggestedQuoteCents).toBeGreaterThan(forecast.estimatedRealSpendCents);
    expect(forecast.expectedGrossMarginPercent).toBeGreaterThan(50);
  });
});

describe("buildAssetReadiness", () => {
  it("marks projects as ready when production assets are complete", () => {
    const readiness = buildAssetReadiness({
      totalEpisodes: 2,
      characterCount: 5,
      mainCharacterCount: 3,
      costumeCount: 3,
      sceneCount: 4,
      propCount: 2,
      assignedEpisodeCount: 2,
      worldBibleWarnings: [],
    });

    expect(readiness.status).toBe("READY");
    expect(readiness.score).toBe(100);
    expect(readiness.nextAction).toContain("资产已就绪");
  });

  it("explains missing assets before storyboard work starts", () => {
    const readiness = buildAssetReadiness({
      totalEpisodes: 3,
      characterCount: 0,
      mainCharacterCount: 0,
      costumeCount: 0,
      sceneCount: 0,
      propCount: 0,
      assignedEpisodeCount: 0,
      worldBibleWarnings: [],
    });

    expect(readiness.status).toBe("NEEDS_ASSETS");
    expect(readiness.blockers.length).toBeGreaterThan(0);
    expect(readiness.warnings.length).toBeGreaterThan(0);
  });
});
