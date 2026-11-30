import { describe, expect, it } from "vitest";
import { buildVisualAssetSlots, buildVisualAssetSummary } from "./library";

describe("buildVisualAssetSlots", () => {
  it("creates required character, scene and prop slots", () => {
    const slots = buildVisualAssetSlots({
      characters: [{ id: "char1", name: "女主", referenceImage: null }],
      scenes: [{ id: "scene1", title: "灵泉密室" }],
      propNames: ["灵石"],
      records: [],
    });

    expect(slots).toHaveLength(9);
    expect(slots.filter((slot) => slot.blocker)).toHaveLength(4);
    expect(slots.some((slot) => slot.slotKey === "portrait" && slot.status === "MISSING")).toBe(true);
    expect(slots.some((slot) => slot.slotKey === "scene_empty")).toBe(true);
    expect(slots.some((slot) => slot.slotKey === "prop_single")).toBe(true);
  });

  it("uses character reference image as portrait slot", () => {
    const slots = buildVisualAssetSlots({
      characters: [{ id: "char1", name: "女主", referenceImage: "uploads/characters/a.png" }],
      scenes: [],
      propNames: [],
      records: [],
    });

    const portrait = slots.find((slot) => slot.slotKey === "portrait");
    expect(portrait?.status).toBe("READY");
    expect(portrait?.filePath).toContain("a.png");
  });

  it("uses persisted visual asset records", () => {
    const slots = buildVisualAssetSlots({
      characters: [],
      scenes: [{ id: "scene1", title: "灵泉密室" }],
      propNames: [],
      records: [{
        id: "scene:scene1:scene_empty",
        ownerType: "scene",
        ownerId: "scene1",
        slotKey: "scene_empty",
        filePath: "uploads/visual-assets/scene.svg",
        generatedAt: "2026-08-21T00:00:00.000Z",
        source: "mock",
      }],
    });

    expect(slots.find((slot) => slot.slotKey === "scene_empty")?.status).toBe("READY");
  });
});

describe("buildVisualAssetSummary", () => {
  it("fails closed when critical slots are missing", () => {
    const slots = buildVisualAssetSlots({
      characters: [{ id: "char1", name: "女主", referenceImage: null }],
      scenes: [],
      propNames: [],
      records: [],
    });
    const summary = buildVisualAssetSummary(slots);

    expect(summary.readinessScore).toBeLessThan(100);
    expect(summary.blockerSlots).toBeGreaterThan(0);
    expect(summary.nextAction).toContain("角色头像");
  });

  it("marks all slots ready when every slot has a file", () => {
    const slots = buildVisualAssetSlots({
      characters: [{ id: "char1", name: "女主", referenceImage: "uploads/characters/a.png" }],
      scenes: [],
      propNames: [],
      records: [
        {
          id: "character:char1:full_body",
          ownerType: "character",
          ownerId: "char1",
          slotKey: "full_body",
          filePath: "uploads/full.svg",
          generatedAt: "2026-08-21T00:00:00.000Z",
          source: "mock",
        },
        {
          id: "character:char1:expression_sheet",
          ownerType: "character",
          ownerId: "char1",
          slotKey: "expression_sheet",
          filePath: "uploads/expression.svg",
          generatedAt: "2026-08-21T00:00:00.000Z",
          source: "mock",
        },
        {
          id: "character:char1:pose_sheet",
          ownerType: "character",
          ownerId: "char1",
          slotKey: "pose_sheet",
          filePath: "uploads/pose.svg",
          generatedAt: "2026-08-21T00:00:00.000Z",
          source: "mock",
        },
      ],
    });

    const summary = buildVisualAssetSummary(slots);
    expect(summary.readySlots).toBe(summary.totalSlots);
    expect(summary.blockerSlots).toBe(0);
    expect(summary.nextAction).toContain("已就绪");
  });
});
