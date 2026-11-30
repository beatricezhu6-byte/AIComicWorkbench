import { describe, expect, it } from "vitest";
import { buildShotQaCard, buildShotQaSummary, buildShotRepairPatch } from "./shot-qa";

const baseShot = {
  id: "shot1",
  projectId: "project1",
  sequence: 1,
  prompt: "女主举起灵石，水光映在脸上，背景是灵泉密室。",
  motionScript: "女主慢慢抬手，灵石亮起，镜头轻微推进。",
  cameraDirection: "slow push-in",
  duration: 6,
  videoScript: "",
  videoPrompt: "",
  transitionIn: "cut",
  transitionOut: "cut",
  episodeId: "ep1",
  versionId: null,
  sceneId: "scene1",
  compositionGuide: "中近景，灵石在画面右上三分线。",
  focalPoint: "发光灵石和女主眼神",
  depthOfField: "medium",
  soundDesign: "水声和灵石低频嗡鸣",
  musicCue: "",
  costumeOverrides: "",
  isStale: 0,
  status: "pending" as const,
};

const baseEpisode = {
  id: "ep1",
  projectId: "project1",
  title: "第一集",
  description: "",
  keywords: "",
  idea: "",
  script: "",
  outline: "",
  sequence: 1,
  status: "draft" as const,
  generationMode: "keyframe" as const,
  scriptHash: "",
  colorPalette: "",
  targetDuration: 0,
  bgmUrl: "",
  finalVideoUrl: null,
  workflowState: "",
  createdAt: new Date(),
  updatedAt: new Date(),
};

const baseScene = {
  id: "scene1",
  episodeId: "ep1",
  projectId: "project1",
  title: "灵泉密室",
  description: "固定地下密室。",
  lighting: "冷蓝水光。",
  colorPalette: "冷蓝、银白。",
  sequence: 1,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe("buildShotQaCard", () => {
  it("marks a complete shot as ready", () => {
    const card = buildShotQaCard({
      shot: baseShot,
      episode: baseEpisode,
      scene: baseScene,
      dialogueCount: 1,
    });

    expect(card.readinessScore).toBe(100);
    expect(card.issues).toHaveLength(0);
    expect(card.lockedChecks.scene).toBe(true);
  });

  it("fails closed when script and scene are missing", () => {
    const card = buildShotQaCard({
      shot: {
        ...baseShot,
        prompt: "",
        videoScript: "",
        sceneId: null,
        motionScript: "",
        cameraDirection: "static",
        compositionGuide: "",
        focalPoint: "",
        soundDesign: "",
        duration: 18,
      },
      episode: baseEpisode,
      scene: null,
      dialogueCount: 0,
    });

    expect(card.readinessScore).toBeLessThan(40);
    expect(card.issues.filter((issue) => issue.level === "BLOCKER")).toHaveLength(2);
    expect(card.nextAction).toContain("脚本");
  });
});

describe("buildShotQaSummary", () => {
  it("keeps empty shot qa in not-ready state", () => {
    const summary = buildShotQaSummary([]);

    expect(summary.totalShots).toBe(0);
    expect(summary.readyShots).toBe(0);
    expect(summary.nextAction).toContain("分镜");
  });

  it("summarizes ready and blocked shots", () => {
    const ready = buildShotQaCard({
      shot: baseShot,
      episode: baseEpisode,
      scene: baseScene,
      dialogueCount: 1,
    });
    const blocked = buildShotQaCard({
      shot: { ...baseShot, id: "shot2", prompt: "", sceneId: null },
      episode: baseEpisode,
      scene: null,
      dialogueCount: 1,
    });

    const summary = buildShotQaSummary([ready, blocked]);

    expect(summary.totalShots).toBe(2);
    expect(summary.readyShots).toBe(1);
    expect(summary.blockers).toBeGreaterThan(0);
  });
});

describe("buildShotRepairPatch", () => {
  it("fills only missing production fields", () => {
    const { patch, repairedFields } = buildShotRepairPatch({
      shot: {
        ...baseShot,
        prompt: "",
        videoScript: "",
        motionScript: "",
        cameraDirection: "static",
        sceneId: null,
        compositionGuide: "",
        focalPoint: "",
        soundDesign: "",
        duration: 18,
      },
      scene: baseScene,
      dialogueCount: 0,
    });

    expect(patch).toMatchObject({
      sceneId: "scene1",
      cameraDirection: "slow push-in",
      compositionGuide: "rule_of_thirds",
      duration: 6,
    });
    expect(repairedFields).toEqual(expect.arrayContaining([
      "prompt",
      "motionScript",
      "sceneId",
      "focalPoint",
      "soundDesign",
      "duration",
      "videoScript",
    ]));
  });

  it("does not overwrite completed shot details", () => {
    const { patch, repairedFields } = buildShotRepairPatch({
      shot: { ...baseShot, videoScript: "保持现有视频脚本。" },
      scene: baseScene,
      dialogueCount: 1,
    });

    expect(patch).toEqual({});
    expect(repairedFields).toEqual([]);
  });
});
