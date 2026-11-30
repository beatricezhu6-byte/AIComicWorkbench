import { describe, expect, it } from "vitest";
import { buildPropBibleCard, buildSceneBibleCard, buildScenePropBibleSummary } from "./scene-prop-bible";

const baseScene = {
  id: "scene1",
  episodeId: "ep1",
  projectId: "project1",
  title: "灵泉密室",
  description: "地下圆形密室，中央有发光灵泉，四周石柱刻有龙纹，道具灵石放在泉边石台。",
  lighting: "冷蓝水光从中央灵泉向四周反射，人物边缘有银色轮廓光。",
  colorPalette: "冷蓝、银白、青绿，禁止大面积暖橙。",
  sequence: 1,
  createdAt: new Date(),
  updatedAt: new Date(),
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

describe("buildSceneBibleCard", () => {
  it("marks a locked scene as reusable for commercial production", () => {
    const card = buildSceneBibleCard({
      scene: baseScene,
      episode: baseEpisode,
      shotCount: 3,
      propNames: ["灵石"],
    });

    expect(card.consistencyScore).toBe(100);
    expect(card.issues).toHaveLength(0);
    expect(card.lockedAssets).toMatchObject({
      layout: true,
      lighting: true,
      palette: true,
      props: true,
      shotUsage: true,
    });
  });

  it("fails closed when scene layout is missing", () => {
    const card = buildSceneBibleCard({
      scene: { ...baseScene, description: "", lighting: "", colorPalette: "" },
      episode: baseEpisode,
      shotCount: 0,
      propNames: ["灵石"],
    });

    expect(card.consistencyScore).toBeLessThan(50);
    expect(card.issues.some((issue) => issue.level === "BLOCKER")).toBe(true);
    expect(card.nextAction).toContain("空间布局");
  });
});

describe("buildPropBibleCard", () => {
  it("normalizes imported prop records", () => {
    const prop = buildPropBibleCard({
      name: "灵石",
      description: "掌心大小的青绿色灵石，表面有细小裂纹。",
      visualHint: "半透明玉石材质，弱发光。",
      frequency: 7,
      confidence: "high",
      linkedCharacters: ["女主"],
      evidence: ["女主在灵泉密室举起灵石。"],
    }, 0, ["灵泉密室"]);

    expect(prop.locked).toBe(true);
    expect(prop.linkedScenes).toEqual(["灵泉密室"]);
    expect(prop.confidence).toBe("high");
  });

  it("does not treat nameless shape-less props as ready", () => {
    const prop = buildPropBibleCard("神秘物件", 0, ["灵泉密室"]);

    expect(prop.locked).toBe(false);
    expect(prop.issues.some((issue) => issue.level === "BLOCKER")).toBe(true);
  });
});

describe("buildScenePropBibleSummary", () => {
  it("keeps empty asset bible in not-ready state", () => {
    const summary = buildScenePropBibleSummary([], [], []);

    expect(summary.averageSceneScore).toBe(0);
    expect(summary.nextAction).toContain("导入剧本");
  });

  it("summarizes blockers and warnings", () => {
    const readyScene = buildSceneBibleCard({
      scene: baseScene,
      episode: baseEpisode,
      shotCount: 2,
      propNames: ["灵石"],
    });
    const incompleteScene = buildSceneBibleCard({
      scene: { ...baseScene, id: "scene2", description: "" },
      episode: baseEpisode,
      shotCount: 0,
      propNames: [],
    });
    const prop = buildPropBibleCard("神秘物件", 0, ["灵泉密室"]);

    const summary = buildScenePropBibleSummary([readyScene, incompleteScene], [prop], ["场景资产偏少"]);

    expect(summary.sceneCount).toBe(2);
    expect(summary.propCount).toBe(1);
    expect(summary.blockers).toBeGreaterThan(0);
    expect(summary.warnings).toBeGreaterThan(0);
  });
});
