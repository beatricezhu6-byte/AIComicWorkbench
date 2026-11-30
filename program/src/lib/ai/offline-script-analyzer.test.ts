import { describe, expect, it } from "vitest";
import { analyzeCharactersOffline, analyzeProductionBibleOffline, splitScriptOffline } from "./offline-script-analyzer";

const SCRIPT = `智灵泉

第一章 黄龙初醒

黄龙从泉边醒来。黄龙看见水中的龙影，泉声告诉黄龙去寻找同伴。

第二章 第一个同伴

黄龙来到青木崖。青龙冷冷问黄龙为何而来。黄龙与青龙一起打通山路。
青龙终于相信黄龙，青龙决定与黄龙并肩前行。

第三章 火脉来客

赤龙一次次撞向断岩。黄龙拦住赤龙，青龙找出岩石的薄弱处。
赤龙、黄龙和青龙共同打开道路，赤龙加入队伍。`;

describe("offline script analyzer", () => {
  it("extracts named characters with evidence instead of fixed mock data", () => {
    const result = analyzeCharactersOffline(SCRIPT);
    expect(result.characters.map((character) => character.name)).toEqual(
      expect.arrayContaining(["黄龙", "青龙", "赤龙"]),
    );
    expect(result.characters.find((character) => character.name === "黄龙")?.frequency).toBeGreaterThan(3);
    expect(result.characters.every((character) => character.evidence.length > 0)).toBe(true);
    expect(result.analysis.mode).toBe("offline-rule-based");
  });

  it("splits chapters into production-sized episodes", () => {
    const episodes = splitScriptOffline(SCRIPT, ["黄龙", "青龙", "赤龙"]);
    expect(episodes).toHaveLength(3);
    expect(episodes[1].title).toContain("第二章");
    expect(episodes[1].characters).toEqual(expect.arrayContaining(["黄龙", "青龙"]));
    expect(episodes.every((episode) => episode.idea.includes("【原文素材】"))).toBe(true);
  });
  it("builds an offline production bible for scenes, props, and costumes", () => {
    const productionScript = `
智灵泉
第一章 黄龙初醒

黄龙在智灵泉边醒来。黄龙看见泉水中的龙影，泉水一次次泛起金光。
第二章 青木崖
黄龙来到青木崖，青龙守在石桥旁。石桥下的泉水映出鳞片，青龙提醒黄龙保护泉水。
第三章 火谷
赤龙冲入火谷，火焰照亮岩石裂缝。黄龙、青龙、赤龙围着泉水商量下一步。
`;
    const characters = analyzeCharactersOffline(productionScript).characters;
    const bible = analyzeProductionBibleOffline(productionScript, characters);
    expect(bible.scenes.length).toBeGreaterThan(0);
    expect(bible.props.length).toBeGreaterThan(0);
    expect(bible.costumes.length).toBe(characters.length);
    expect(bible.styleRules.length).toBeGreaterThan(2);
  });
});
