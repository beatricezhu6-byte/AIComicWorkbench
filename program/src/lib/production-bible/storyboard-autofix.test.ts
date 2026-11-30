import { describe, expect, it } from "vitest";
import { buildStoryboardAutofixDrafts, diagnoseStoryboardEpisode } from "./storyboard-autofix";

const baseEpisode = {
  id: "ep1",
  projectId: "project1",
  title: "灵泉危机",
  description: "女主发现灵泉异常，必须在敌人赶到前做出选择。",
  keywords: "灵泉,危机,反转",
  idea: "发现秘密并留下悬念。",
  script: "女主进入灵泉密室，发现灵石裂开，敌人的脚步声逼近。",
  outline: "进入密室、发现异常、冲突升级、结尾悬念。",
  sequence: 1,
  status: "draft" as const,
  generationMode: "keyframe" as const,
  scriptHash: "",
  colorPalette: "冷蓝、银白",
  targetDuration: 36,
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
  description: "地下圆形密室，中央灵泉发光。",
  lighting: "冷蓝水光。",
  colorPalette: "冷蓝、银白。",
  sequence: 1,
  createdAt: new Date(),
  updatedAt: new Date(),
};

function makeShot(sequence: number, text: string) {
  return {
    id: `shot${sequence}`,
    projectId: "project1",
    sequence,
    prompt: text,
    motionScript: `0-3秒：${text}。3-6秒：动作完成并留下悬念。`,
    cameraDirection: "slow push-in",
    duration: 6,
    videoScript: text,
    videoPrompt: null,
    transitionIn: "cut",
    transitionOut: "cut",
    episodeId: "ep1",
    versionId: null,
    sceneId: "scene1",
    compositionGuide: "rule_of_thirds",
    focalPoint: "角色和灵石",
    depthOfField: "medium",
    soundDesign: "水声",
    musicCue: "悬念音乐",
    costumeOverrides: "",
    isStale: 0,
    status: "pending" as const,
  };
}

describe("diagnoseStoryboardEpisode", () => {
  it("blocks empty storyboard", () => {
    const diagnosis = diagnoseStoryboardEpisode(baseEpisode, []);

    expect(diagnosis.shotCount).toBe(0);
    expect(diagnosis.missingShotCount).toBeGreaterThan(0);
    expect(diagnosis.issues.some((issue) => issue.level === "BLOCKER")).toBe(true);
  });

  it("flags thin storyboard without enough hooks", () => {
    const diagnosis = diagnoseStoryboardEpisode(baseEpisode, [
      makeShot(1, "女主走进密室"),
      makeShot(2, "女主看向灵泉"),
    ]);

    expect(diagnosis.issues.some((issue) => issue.message.includes("镜头偏少"))).toBe(true);
    expect(diagnosis.issues.some((issue) => issue.message.includes("悬念"))).toBe(true);
  });
});

describe("buildStoryboardAutofixDrafts", () => {
  it("creates a complete beat sequence for an empty episode", () => {
    const drafts = buildStoryboardAutofixDrafts({
      episode: baseEpisode,
      existingShots: [],
      scene: baseScene,
    });

    expect(drafts).toHaveLength(6);
    expect(drafts[0]).toMatchObject({
      sequence: 1,
      sceneId: "scene1",
      duration: 6,
      compositionGuide: "center_dominant",
    });
    expect(drafts.at(-1)?.transitionOut).toBe("cliffhanger_cut");
  });

  it("does not add shots when the episode is already dense and hooky", () => {
    const existingShots = [
      makeShot(1, "开场危机出现"),
      makeShot(2, "主角发现秘密"),
      makeShot(3, "冲突快速升级"),
      makeShot(4, "情绪反转"),
      makeShot(5, "敌人逼近"),
      makeShot(6, "结尾悬念爆发"),
    ];
    const drafts = buildStoryboardAutofixDrafts({
      episode: baseEpisode,
      existingShots,
      scene: baseScene,
    });

    expect(drafts).toHaveLength(0);
  });
});
