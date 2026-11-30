export interface OfflineCharacter {
  name: string;
  frequency: number;
  description: string;
  visualHint: string;
  confidence: "high" | "medium" | "low";
  evidence: string[];
  aliases: string[];
}

export interface OfflineRelationship {
  characterA: string;
  characterB: string;
  relationType: string;
  description: string;
  evidenceCount: number;
}

export interface OfflineEpisode {
  title: string;
  description: string;
  keywords: string;
  idea: string;
  characters: string[];
  sourceCharCount: number;
  estimatedDurationSeconds: number;
  qaWarnings: string[];
}

export interface OfflineCharacterAnalysis {
  characters: OfflineCharacter[];
  relationships: OfflineRelationship[];
  analysis: {
    mode: "offline-rule-based";
    sourceCharCount: number;
    candidateCount: number;
    warnings: string[];
  };
}

export interface OfflineBibleItem {
  name: string;
  type: "scene" | "prop" | "costume";
  description: string;
  visualHint: string;
  frequency: number;
  confidence: "high" | "medium" | "low";
  evidence: string[];
  linkedCharacters: string[];
  qaWarnings: string[];
}

export interface OfflineProductionBible {
  scenes: OfflineBibleItem[];
  props: OfflineBibleItem[];
  costumes: OfflineBibleItem[];
  styleRules: string[];
  qaWarnings: string[];
  analysis: {
    mode: "offline-rule-based";
    sourceCharCount: number;
    sceneCount: number;
    propCount: number;
    costumeCount: number;
  };
}

const DRAGON_COLORS: Record<string, string> = {
  黄: "暖金与土黄",
  青: "青碧与玉色",
  赤: "赤红与金色",
  红: "赤红与金色",
  白: "月白与银色",
  黑: "玄黑与冷金",
  玄: "玄黑与深蓝",
  金: "鎏金与琥珀",
  银: "银白与冷灰",
  苍: "苍青与灰蓝",
  紫: "深紫与银灰",
  蓝: "湛蓝与月白",
};

const INVALID_NAMES = new Set([
  "五龙", "双龙", "三龙", "群龙", "众龙", "小龙", "幼龙", "神龙",
  "长龙", "游龙", "舞龙", "真龙", "此龙", "有龙", "条龙", "的龙",
  "山风", "泉水", "泉声", "泉意", "众人", "所有人", "下一瞬", "这一刻",
  "有人", "这家伙", "了过去", "灰青爬虫", "小黑龙", "黄龙没", "黄龙没有", "黄龙缓缓",
]);

const COMMON_SURNAMES = "赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦许何吕施张孔曹严华金魏陶姜谢邹苏潘葛范彭郎鲁韦马苗方俞任袁柳唐罗薛雷贺倪汤滕殷毕郝安常于傅皮卞齐康伍余元顾孟黄萧尹姚邵汪祁毛狄米贝明臧计伏成戴宋庞熊纪舒屈项祝董梁杜阮蓝闵席季麻强贾路江童颜郭梅林刁钟徐邱骆高夏蔡田樊胡凌霍虞万柯卢莫房裘缪解应宗丁宣邓郁单杭洪包诸左石崔吉龚程嵇邢裴陆荣翁荀羊甄曲封储靳井段富巫乌焦巴弓牧隗谷车侯宓蓬全班仰秋仲伊宫宁仇甘厉戎祖武符刘景詹龙叶幸司韶黎乔苍双闻莘党翟谭姬申扶堵冉宰郦雍璩桑桂濮牛寿边扈燕冀郏浦尚温庄晏柴瞿阎连茹习艾鱼容向古易廖庾终步耿满弘匡国文寇广禄阙东欧利师巩聂关荆司马上官欧阳夏侯诸葛闻人东方赫连皇甫尉迟公羊澹台公冶宗政濮阳淳于单于太叔申屠公孙仲孙轩辕令狐钟离宇文长孙慕容司徒司空";

const SETTING_KEYWORDS = [
  "智灵泉", "青木崖", "火谷", "断桥", "山腹", "灵泉", "火脉", "水脉",
  "古城", "山林", "悬崖", "石桥", "村落", "宫殿", "战场", "秘境",
];

function normalizeText(text: string): string {
  return text.replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function countOccurrences(text: string, value: string): number {
  return text.match(new RegExp(escapeRegExp(value), "g"))?.length || 0;
}

function sentences(text: string): string[] {
  return text
    .split(/(?<=[。！？!?])|\n+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function compactEvidence(value: string): string {
  return value.replace(/^【.*?】\s*/, "").replace(/\s+/g, " ").slice(0, 110);
}

function collectCharacterNames(text: string): Set<string> {
  const names = new Set<string>();
  const firstLine = text.split("\n").map((line) => line.trim()).find(Boolean);

  for (const match of text.matchAll(/([黄青赤红白黑玄金银苍紫蓝]龙)/g)) {
    names.add(match[1]);
  }

  for (const match of text.matchAll(/(?:名为|名字(?:叫|是)|我叫|他叫|她叫)[“”"']?([\p{Script=Han}A-Za-z][\p{Script=Han}A-Za-z0-9·]{1,7})/gu)) {
    names.add(match[1]);
  }

  for (const match of text.matchAll(/(?:^|[。！？!?\n])([\p{Script=Han}]{2,5})(?=(?:低声|沉声|冷冷|缓缓)?(?:说|道|问|喊|答|开口|点头|摇头|皱眉|沉默|转身|抬手|冲|站|走|笑))/gu)) {
    const dragonName = match[1].match(/[黄青赤红白黑玄金银苍紫蓝]龙/)?.[0];
    const candidate = dragonName || match[1];
    const looksLikeHumanName = candidate.length <= 3 && COMMON_SURNAMES.includes(candidate[0]);
    const hasRoleSuffix = /(?:龙|先生|小姐|大人|老人|少年|少女)$/.test(candidate);
    if (looksLikeHumanName || hasRoleSuffix) names.add(candidate);
  }

  if (firstLine && firstLine.length >= 2 && firstLine.length <= 8 && countOccurrences(text, firstLine) >= 3) {
    names.add(firstLine);
  }

  if (names.has("玄龙")) names.delete("黑龙");
  return new Set([...names].filter((name) => !INVALID_NAMES.has(name) && name.length <= 8));
}

function aliasesFor(name: string, text: string): string[] {
  const candidates: Record<string, string[]> = {
    黄龙: ["土黄色的小爬虫", "小爬虫"],
    青龙: ["灰青爬虫", "灰青色的小爬虫"],
    赤龙: ["赤红小爬虫", "赤红的小爬虫"],
    白龙: ["白色小爬虫", "白色的小爬虫"],
    玄龙: ["小黑龙", "黑龙"],
  };
  return (candidates[name] || []).filter((alias) => text.includes(alias));
}

function visualProfile(name: string, context: string[]): { hint: string; description: string } {
  const color = DRAGON_COLORS[name[0]];
  const joined = context.join(" ");
  const form = joined.includes("少年") ? "少年人形" : joined.includes("少女") ? "少女人形" : "龙系角色";
  const clothing = joined.match(/(?:身披|一名|化作|而是)([^。！？]{0,32}(?:长衣|衣袍|少年|少女))/)?.[1];
  const evidenceNote = compactEvidence(context[0] || `${name}在原文中出现`);

  if (color) {
    return {
      hint: `${color.split("与")[0]} ${form}`,
      description: `${name}是原文中的高频${form}，主色为${color}，需要保留龙角、鳞纹和对应元素灵息作为跨镜头身份锚点。${clothing ? `原文造型线索：${clothing}。` : "服装应采用同色系材质并固定轮廓。"} 性格与动作依据原文片段校准：“${evidenceNote}”。`,
    };
  }

  return {
    hint: `${name.slice(0, 4)} 核心意志`,
    description: `${name}是具有叙事作用的命名角色或意志体。造型需要固定轮廓、主色、发声方式和标志性光效，并根据原文证据保持一致：“${evidenceNote}”。`,
  };
}

export function analyzeCharactersOffline(source: string): OfflineCharacterAnalysis {
  const text = normalizeText(source);
  const allSentences = sentences(text);
  const names = [...collectCharacterNames(text)];

  const characters = names
    .map((name) => {
      const aliases = aliasesFor(name, text);
      const frequency = countOccurrences(text, name) + aliases.reduce((total, alias) => total + countOccurrences(text, alias), 0);
      const evidence = allSentences
        .filter((sentence) => sentence.includes(name) || aliases.some((alias) => sentence.includes(alias)))
        .map(compactEvidence)
        .filter((item, index, list) => item.length > name.length && list.indexOf(item) === index)
        .slice(0, 3);
      const profile = visualProfile(name, evidence);
      return {
        name,
        frequency,
        description: profile.description,
        visualHint: profile.hint,
        confidence: frequency >= 5 ? "high" as const : frequency >= 2 ? "medium" as const : "low" as const,
        evidence,
        aliases,
      };
    })
    .filter((character) => character.frequency >= 2)
    .sort((a, b) => b.frequency - a.frequency || a.name.localeCompare(b.name, "zh-CN"));

  const paragraphs = text.split(/\n{2,}/).map((item) => item.trim()).filter(Boolean);
  const pairCounts = new Map<string, number>();
  for (const paragraph of paragraphs) {
    const present = characters.filter((character) => paragraph.includes(character.name));
    for (let i = 0; i < present.length; i += 1) {
      for (let j = i + 1; j < present.length; j += 1) {
        const pair = [present[i].name, present[j].name].sort((a, b) => a.localeCompare(b, "zh-CN"));
        const key = pair.join("\u0000");
        pairCounts.set(key, (pairCounts.get(key) || 0) + 1);
      }
    }
  }

  const relationships = [...pairCounts.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 24)
    .map(([key, evidenceCount]) => {
      const [characterA, characterB] = key.split("\u0000");
      return {
        characterA,
        characterB,
        relationType: "共同登场",
        description: `两者在 ${evidenceCount} 个原文段落中共同出现，需在角色关系确认时细化为同伴、对手或其他关系。`,
        evidenceCount,
      };
    });

  const warnings: string[] = [];
  if (characters.length === 0) warnings.push("未识别到可靠命名角色，请人工添加角色或改用真实文本模型复核。");
  if (characters.some((character) => character.confidence === "low")) warnings.push("存在低置信度角色，进入资产生成前必须人工确认。");

  return {
    characters,
    relationships,
    analysis: {
      mode: "offline-rule-based",
      sourceCharCount: text.length,
      candidateCount: names.length,
      warnings,
    },
  };
}

interface Section {
  heading: string;
  body: string;
}

function splitIntoSections(text: string): Section[] {
  const lines = normalizeText(text).split("\n");
  const sections: Section[] = [];
  let heading = "开篇";
  let body: string[] = [];
  const flush = () => {
    const content = body.join("\n").trim();
    const isDocumentTitle = heading === "开篇" && content.length <= 30 && !/[。！？!?]/.test(content);
    if (content && !isDocumentTitle) sections.push({ heading, body: content });
    body = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const match = line.match(/^(序章|楔子|第[一二三四五六七八九十百零〇0-9]+章)\s*[：:、.-]?\s*(.*)$/);
    if (match) {
      flush();
      heading = `${match[1]}${match[2] ? ` ${match[2]}` : ""}`;
    } else {
      body.push(rawLine);
    }
  }
  flush();
  return sections.length ? sections : [{ heading: "第1集", body: normalizeText(text) }];
}

function splitSectionBody(body: string, targetChars = 1100): string[] {
  const paragraphs = body.split(/\n{2,}/).map((item) => item.trim()).filter(Boolean);
  const chunks: string[] = [];
  let current: string[] = [];
  let size = 0;

  for (const paragraph of paragraphs) {
    if (size >= 700 && size + paragraph.length > targetChars * 1.35) {
      chunks.push(current.join("\n\n"));
      current = [];
      size = 0;
    }
    current.push(paragraph);
    size += paragraph.length;
  }
  if (current.length) chunks.push(current.join("\n\n"));
  return chunks;
}

function episodeSuffix(index: number, total: number): string {
  if (total === 1) return "";
  if (total === 2) return index === 0 ? "（上）" : "（下）";
  if (total === 3) return ["（上）", "（中）", "（下）"][index];
  return `（第${index + 1}幕）`;
}

function buildEpisodeDescription(chunk: string): string {
  const parts = sentences(chunk).filter((item) => !item.startsWith("【"));
  if (!parts.length) return "本集依据原文章节拆分，待确认剧情摘要。";
  const opening = compactEvidence(parts[0]);
  const ending = compactEvidence(parts[parts.length - 1]);
  return opening === ending ? opening : `${opening} 本集收束于：${ending}`;
}

export function splitScriptOffline(source: string, knownCharacters: string[] = []): OfflineEpisode[] {
  const text = normalizeText(source);
  const detected = knownCharacters.length ? knownCharacters : analyzeCharactersOffline(text).characters.map((item) => item.name);
  const episodes: OfflineEpisode[] = [];

  for (const section of splitIntoSections(text)) {
    const chunks = splitSectionBody(section.body);
    chunks.forEach((chunk, index) => {
      const characters = detected.filter((name) => chunk.includes(name));
      const settings = SETTING_KEYWORDS.filter((keyword) => chunk.includes(keyword));
      const qaWarnings: string[] = [];
      if (!characters.length) qaWarnings.push("本段未匹配到已确认角色，需要检查是否为旁白集或角色漏识别。");
      if (chunk.length < 350) qaWarnings.push("原文段落较短，改编时需补足冲突、动作或悬念。");
      if (!/[“”"：:]/.test(chunk)) qaWarnings.push("对白较少，进入分镜前需要补充可表演对白或旁白策略。");

      episodes.push({
        title: `${section.heading}${episodeSuffix(index, chunks.length)}`,
        description: buildEpisodeDescription(chunk),
        keywords: [...new Set([...characters.slice(0, 4), ...settings.slice(0, 3)])].join("，") || "剧情推进",
        idea: `【原文章节】${section.heading}\n【生产建议】保留本段核心冲突，开场10秒内建立目标，中段制造阻碍，结尾保留转折或悬念。\n【原文素材】\n${chunk}`,
        characters,
        sourceCharCount: chunk.length,
        estimatedDurationSeconds: Math.max(45, Math.min(180, Math.round(chunk.length / 7))),
        qaWarnings,
      });
    });
  }

  return episodes;
}

const SCENE_CANDIDATES = [
  "智灵泉", "青木崖", "火谷", "断桥", "山腹", "灵泉", "火脉", "水脉",
  "古城", "山林", "悬崖", "石桥", "村落", "宫殿", "战场", "秘境",
  "泉边", "洞口", "山路", "谷底", "崖边", "桥头", "林中", "水面",
];

const PROP_CANDIDATES = [
  "泉水", "泉眼", "石桥", "断桥", "鳞片", "龙影", "火脉", "水脉",
  "石块", "藤蔓", "火焰", "裂缝", "岩石", "树根", "青木", "冷泉",
  "玉佩", "令牌", "长剑", "铃铛", "药瓶", "竹简", "卷轴", "灯笼",
];

function surroundingEvidence(text: string, keyword: string, limit = 3): string[] {
  return sentences(text)
    .filter((sentence) => sentence.includes(keyword))
    .map(compactEvidence)
    .filter((item, index, list) => item.length > keyword.length && list.indexOf(item) === index)
    .slice(0, limit);
}

function linkedCharactersForEvidence(evidence: string[], characterNames: string[]): string[] {
  const joined = evidence.join("\n");
  return characterNames.filter((name) => joined.includes(name)).slice(0, 8);
}

function confidenceFromFrequency(frequency: number): "high" | "medium" | "low" {
  if (frequency >= 5) return "high";
  if (frequency >= 2) return "medium";
  return "low";
}

function buildSceneItem(text: string, name: string, characterNames: string[]): OfflineBibleItem | null {
  const frequency = countOccurrences(text, name);
  if (frequency <= 0) return null;
  const evidence = surroundingEvidence(text, name);
  const linkedCharacters = linkedCharactersForEvidence(evidence, characterNames);
  const qaWarnings: string[] = [];
  if (frequency === 1) qaWarnings.push("只出现一次，确认是否需要独立场景资产。");
  if (!linkedCharacters.length) qaWarnings.push("未匹配到登场角色，后续分镜前需要人工确认用途。");

  return {
    name,
    type: "scene",
    description: `${name} 是剧本中的固定生产场景，需要锁定空间结构、主色、光源方向和可复用机位，避免后续镜头每次生成成不同地点。`,
    visualHint: `${name} 固定场景参考图，清晰空间层次，保留标志性地貌与光色`,
    frequency,
    confidence: confidenceFromFrequency(frequency),
    evidence,
    linkedCharacters,
    qaWarnings,
  };
}

function buildPropItem(text: string, name: string, characterNames: string[]): OfflineBibleItem | null {
  const frequency = countOccurrences(text, name);
  if (frequency <= 1) return null;
  const evidence = surroundingEvidence(text, name);
  const linkedCharacters = linkedCharactersForEvidence(evidence, characterNames);
  const qaWarnings: string[] = [];
  if (frequency < 3) qaWarnings.push("出现次数偏少，确认是关键道具还是普通环境物。");

  return {
    name,
    type: "prop",
    description: `${name} 在剧本中重复出现，建议进入道具库并固定造型、尺寸、材质和发光/破损状态。`,
    visualHint: `${name} 单体道具设定图，正侧视，材质清楚，尺寸关系明确`,
    frequency,
    confidence: confidenceFromFrequency(frequency),
    evidence,
    linkedCharacters,
    qaWarnings,
  };
}

function buildCostumeItems(text: string, characters: OfflineCharacter[]): OfflineBibleItem[] {
  return characters.map((character) => {
    const evidence = character.evidence.length ? character.evidence : surroundingEvidence(text, character.name, 2);
    const linkedCharacters = [character.name];
    const qaWarnings: string[] = [];
    if (!character.visualHint) qaWarnings.push("缺少外观锚点，生成角色参考图前需要补充。");
    if (character.confidence !== "high") qaWarnings.push("角色识别置信度不足，服装锁定前需要复核。");

    return {
      name: `${character.name} 默认服装`,
      type: "costume" as const,
      description: `${character.name} 的默认造型方案。需要固定主色、轮廓、龙角/鳞纹/衣摆等身份锚点，并在每个镜头沿用。${character.description}`,
      visualHint: character.visualHint || `${character.name} 默认服装与身份锚点`,
      frequency: character.frequency,
      confidence: character.confidence,
      evidence,
      linkedCharacters,
      qaWarnings,
    };
  });
}

function inferStyleRules(text: string): string[] {
  const rules = [
    "角色参考图必须固定龙角、鳞纹、主色和体型比例。",
    "场景参考图必须是纯环境，不混入角色，方便后续视频多参考图复用。",
    "每集分镜前先检查角色、场景、道具是否都有已确认资产。",
  ];
  if (/泉|水|冷|青木|白龙/.test(text)) rules.push("水系场景以冷色、雾气、反光和层次化水面为核心视觉锚点。");
  if (/火|赤|岩|谷|裂缝/.test(text)) rules.push("火系场景以暖色、岩石裂纹、火光边缘和热浪形变为核心视觉锚点。");
  if (/龙|鳞|角/.test(text)) rules.push("龙族角色必须在近景、中景、远景都保留可识别的角形和鳞纹符号。");
  return rules;
}

export function analyzeProductionBibleOffline(
  source: string,
  knownCharacters?: OfflineCharacter[],
): OfflineProductionBible {
  const text = normalizeText(source);
  const characterAnalysis = knownCharacters?.length
    ? { characters: knownCharacters }
    : analyzeCharactersOffline(text);
  const characterNames = characterAnalysis.characters.map((character) => character.name);

  const scenes = SCENE_CANDIDATES
    .map((name) => buildSceneItem(text, name, characterNames))
    .filter((item): item is OfflineBibleItem => Boolean(item))
    .sort((a, b) => b.frequency - a.frequency || a.name.localeCompare(b.name, "zh-CN"))
    .slice(0, 18);

  const props = PROP_CANDIDATES
    .map((name) => buildPropItem(text, name, characterNames))
    .filter((item): item is OfflineBibleItem => Boolean(item))
    .sort((a, b) => b.frequency - a.frequency || a.name.localeCompare(b.name, "zh-CN"))
    .slice(0, 18);

  const costumes = buildCostumeItems(text, characterAnalysis.characters)
    .sort((a, b) => b.frequency - a.frequency || a.name.localeCompare(b.name, "zh-CN"))
    .slice(0, 24);

  const qaWarnings: string[] = [];
  if (scenes.length < 2) qaWarnings.push("场景资产偏少，长剧生成前建议补充固定场景。");
  if (costumes.some((item) => item.confidence !== "high")) qaWarnings.push("存在低置信服装资产，进入角色参考图前需要确认。");
  if (!props.length) qaWarnings.push("未识别到可复用道具，若剧本有关键物件请人工添加。");

  return {
    scenes,
    props,
    costumes,
    styleRules: inferStyleRules(text),
    qaWarnings,
    analysis: {
      mode: "offline-rule-based",
      sourceCharCount: text.length,
      sceneCount: scenes.length,
      propCount: props.length,
      costumeCount: costumes.length,
    },
  };
}
