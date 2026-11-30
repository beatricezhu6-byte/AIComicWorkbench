import { describe, expect, it } from "vitest";
import { buildCharacterBibleCard, buildCharacterBibleSummary } from "./character-bible";

const baseCharacter = {
  id: "char1",
  projectId: "project1",
  name: "林墨",
  description: "年轻修士，冷静克制，黑发，常穿深色外袍。",
  visualHint: "正脸清晰，全身比例修长，黑色长袍，银色腰带。",
  referenceImage: "/uploads/characters/linmo.png",
  referenceImageHistory: JSON.stringify(["v1", "v2"]),
  scope: "main" as const,
  performanceStyle: "表情克制，常见姿势是单手握剑，警惕时微微侧身。",
  heightCm: 178,
  bodyType: "athletic",
  isStale: 0,
  episodeId: null,
};

describe("buildCharacterBibleCard", () => {
  it("marks a fully described character as production ready", () => {
    const card = buildCharacterBibleCard({
      character: baseCharacter,
      costumes: [
        {
          id: "costume1",
          name: "默认黑袍",
          description: "深色长袍，全身服装固定，银色腰带。",
          referenceImage: "/uploads/costumes/linmo.png",
        },
      ],
      episodes: [{ id: "ep1", title: "第一集", sequence: 1 }],
      relations: [],
    });

    expect(card.consistencyScore).toBe(100);
    expect(card.issues).toHaveLength(0);
    expect(card.lockedAssets).toMatchObject({
      portrait: true,
      fullBody: true,
      expressionSheet: true,
      poseSheet: true,
      costume: true,
    });
  });

  it("surfaces blockers when reference image and core description are missing", () => {
    const card = buildCharacterBibleCard({
      character: {
        ...baseCharacter,
        description: "",
        visualHint: "",
        referenceImage: null,
        performanceStyle: "",
        heightCm: 0,
      },
      costumes: [],
      episodes: [],
      relations: [],
    });

    expect(card.consistencyScore).toBeLessThan(50);
    expect(card.issues.some((issue) => issue.level === "BLOCKER")).toBe(true);
    expect(card.nextAction).toContain("标准参考图");
  });
});

describe("buildCharacterBibleSummary", () => {
  it("does not mark an empty bible as ready", () => {
    const summary = buildCharacterBibleSummary([]);

    expect(summary.averageConsistencyScore).toBe(0);
    expect(summary.nextAction).toContain("导入剧本");
  });

  it("summarizes locked characters and next action", () => {
    const ready = buildCharacterBibleCard({
      character: baseCharacter,
      costumes: [{ id: "c1", name: "默认", description: "全身服装和姿势固定", referenceImage: null }],
      episodes: [{ id: "ep1", title: "第一集", sequence: 1 }],
      relations: [],
    });
    const incomplete = buildCharacterBibleCard({
      character: { ...baseCharacter, id: "char2", name: "阿七", referenceImage: null },
      costumes: [],
      episodes: [],
      relations: [],
    });

    const summary = buildCharacterBibleSummary([ready, incomplete]);

    expect(summary.totalCharacters).toBe(2);
    expect(summary.lockedCharacters).toBe(1);
    expect(summary.blockers).toBeGreaterThan(0);
    expect(summary.nextAction).toContain("标准参考图");
  });
});
