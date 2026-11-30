import fs from "node:fs";
import path from "node:path";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { characters, projects, scenes } from "@/lib/db/schema";

export type VisualAssetOwnerType = "character" | "scene" | "prop";
export type VisualAssetSlotKey =
  | "portrait"
  | "full_body"
  | "expression_sheet"
  | "pose_sheet"
  | "scene_empty"
  | "scene_lighting"
  | "scene_camera"
  | "prop_single"
  | "prop_usage";

export interface VisualAssetSlot {
  id: string;
  ownerType: VisualAssetOwnerType;
  ownerId: string;
  ownerName: string;
  slotKey: VisualAssetSlotKey;
  label: string;
  description: string;
  filePath: string | null;
  status: "READY" | "MISSING";
  blocker: boolean;
  nextAction: string;
}

export interface VisualAssetSummary {
  totalSlots: number;
  readySlots: number;
  missingSlots: number;
  blockerSlots: number;
  readinessScore: number;
  nextAction: string;
}

export interface VisualAssetLibrary {
  summary: VisualAssetSummary;
  slots: VisualAssetSlot[];
}

interface VisualAssetRecord {
  id: string;
  ownerType: VisualAssetOwnerType;
  ownerId: string;
  slotKey: VisualAssetSlotKey;
  filePath: string;
  generatedAt: string;
  source: "mock";
}

interface WorldSettingWithVisualAssets {
  props?: unknown[];
  visualAssets?: VisualAssetRecord[];
  [key: string]: unknown;
}

const CHARACTER_SLOTS: Array<Pick<VisualAssetSlot, "slotKey" | "label" | "description" | "blocker">> = [
  { slotKey: "portrait", label: "正面头像", description: "角色脸、发型、颜色和身份锚点。", blocker: true },
  { slotKey: "full_body", label: "全身标准图", description: "身高、体型、服装比例和轮廓。", blocker: true },
  { slotKey: "expression_sheet", label: "表情表", description: "常用情绪表演和嘴型参考。", blocker: false },
  { slotKey: "pose_sheet", label: "姿势表", description: "标志动作、站姿和手势规则。", blocker: false },
];

const SCENE_SLOTS: Array<Pick<VisualAssetSlot, "slotKey" | "label" | "description" | "blocker">> = [
  { slotKey: "scene_empty", label: "场景空镜", description: "无角色的固定空间结构。", blocker: true },
  { slotKey: "scene_lighting", label: "光线版本", description: "固定时间段、主光源和氛围。", blocker: false },
  { slotKey: "scene_camera", label: "关键机位", description: "常用构图、焦点和空间层次。", blocker: false },
];

const PROP_SLOTS: Array<Pick<VisualAssetSlot, "slotKey" | "label" | "description" | "blocker">> = [
  { slotKey: "prop_single", label: "单体标准图", description: "道具材质、尺寸、颜色和造型。", blocker: true },
  { slotKey: "prop_usage", label: "使用状态图", description: "道具被持握、启动、破损或发光时的状态。", blocker: false },
];

function parseWorldSetting(value: string | null): WorldSettingWithVisualAssets {
  if (!value?.trim()) return {};
  try {
    const parsed = JSON.parse(value) as unknown;
    return typeof parsed === "object" && parsed !== null ? parsed as WorldSettingWithVisualAssets : {};
  } catch {
    return {};
  }
}

function normalizePropName(input: unknown, index: number): string {
  if (typeof input === "string" && input.trim()) return input.trim();
  if (typeof input === "object" && input !== null) {
    const record = input as Record<string, unknown>;
    const name = record.name || record.title;
    if (typeof name === "string" && name.trim()) return name.trim();
  }
  return `道具 ${index + 1}`;
}

function recordKey(ownerType: VisualAssetOwnerType, ownerId: string, slotKey: VisualAssetSlotKey): string {
  return `${ownerType}:${ownerId}:${slotKey}`;
}

function buildSlot(params: {
  ownerType: VisualAssetOwnerType;
  ownerId: string;
  ownerName: string;
  slot: Pick<VisualAssetSlot, "slotKey" | "label" | "description" | "blocker">;
  filePath: string | null;
}): VisualAssetSlot {
  const status = params.filePath ? "READY" : "MISSING";
  return {
    id: recordKey(params.ownerType, params.ownerId, params.slot.slotKey),
    ownerType: params.ownerType,
    ownerId: params.ownerId,
    ownerName: params.ownerName,
    slotKey: params.slot.slotKey,
    label: params.slot.label,
    description: params.slot.description,
    filePath: params.filePath,
    status,
    blocker: params.slot.blocker,
    nextAction: status === "READY"
      ? "标准图已就绪，可供后续关键帧和视频生成复用。"
      : `生成${params.slot.label}，锁定${params.ownerName}的视觉一致性。`,
  };
}

export function buildVisualAssetSummary(slots: VisualAssetSlot[]): VisualAssetSummary {
  if (!slots.length) {
    return {
      totalSlots: 0,
      readySlots: 0,
      missingSlots: 0,
      blockerSlots: 0,
      readinessScore: 0,
      nextAction: "先导入剧本并建立角色、场景和道具库，再生成标准图。",
    };
  }
  const readySlots = slots.filter((slot) => slot.status === "READY").length;
  const missingSlots = slots.length - readySlots;
  const blockerSlots = slots.filter((slot) => slot.status === "MISSING" && slot.blocker).length;
  const readinessScore = Math.round((readySlots / slots.length) * 100);
  return {
    totalSlots: slots.length,
    readySlots,
    missingSlots,
    blockerSlots,
    readinessScore,
    nextAction: blockerSlots > 0
      ? "先补齐角色头像、全身、场景空镜和道具单体图，再进入真实模型生成。"
      : missingSlots > 0
        ? "继续补表情、姿势、光线版本和使用状态图，提高商业一致性。"
        : "视觉资产库已就绪，可以进入付费图片/视频模型验证。",
  };
}

export function buildVisualAssetSlots(params: {
  characters: Array<Pick<typeof characters.$inferSelect, "id" | "name" | "referenceImage">>;
  scenes: Array<Pick<typeof scenes.$inferSelect, "id" | "title">>;
  propNames: string[];
  records: VisualAssetRecord[];
}): VisualAssetSlot[] {
  const recordMap = new Map(params.records.map((record) => [recordKey(record.ownerType, record.ownerId, record.slotKey), record.filePath]));
  const slots: VisualAssetSlot[] = [];

  for (const character of params.characters) {
    for (const slot of CHARACTER_SLOTS) {
      const filePath = slot.slotKey === "portrait"
        ? character.referenceImage || recordMap.get(recordKey("character", character.id, slot.slotKey)) || null
        : recordMap.get(recordKey("character", character.id, slot.slotKey)) || null;
      slots.push(buildSlot({ ownerType: "character", ownerId: character.id, ownerName: character.name, slot, filePath }));
    }
  }

  for (const scene of params.scenes) {
    for (const slot of SCENE_SLOTS) {
      slots.push(buildSlot({
        ownerType: "scene",
        ownerId: scene.id,
        ownerName: scene.title || "未命名场景",
        slot,
        filePath: recordMap.get(recordKey("scene", scene.id, slot.slotKey)) || null,
      }));
    }
  }

  params.propNames.forEach((name, index) => {
    const ownerId = `prop-${index + 1}-${name}`;
    for (const slot of PROP_SLOTS) {
      slots.push(buildSlot({
        ownerType: "prop",
        ownerId,
        ownerName: name,
        slot,
        filePath: recordMap.get(recordKey("prop", ownerId, slot.slotKey)) || null,
      }));
    }
  });

  return slots;
}

export async function loadVisualAssetLibrary(projectId: string): Promise<VisualAssetLibrary> {
  const [project] = await db.select().from(projects).where(eq(projects.id, projectId));
  const worldSetting = parseWorldSetting(project?.worldSetting || null);
  const records = Array.isArray(worldSetting.visualAssets) ? worldSetting.visualAssets : [];
  const [characterRows, sceneRows] = await Promise.all([
    db.select({ id: characters.id, name: characters.name, referenceImage: characters.referenceImage })
      .from(characters)
      .where(eq(characters.projectId, projectId))
      .orderBy(asc(characters.name)),
    db.select({ id: scenes.id, title: scenes.title })
      .from(scenes)
      .where(eq(scenes.projectId, projectId))
      .orderBy(asc(scenes.sequence)),
  ]);
  const propNames = (worldSetting.props || []).map((item, index) => normalizePropName(item, index));
  const slots = buildVisualAssetSlots({ characters: characterRows, scenes: sceneRows, propNames, records });
  return {
    summary: buildVisualAssetSummary(slots),
    slots,
  };
}

function escapeSvgText(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;",
  }[char] || char));
}

function mockSvg(ownerName: string, label: string, ownerType: VisualAssetOwnerType): string {
  const color = ownerType === "character" ? "#B64A8C" : ownerType === "scene" ? "#2563EB" : "#D97706";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
  <rect width="1280" height="720" fill="#F7F7F5"/>
  <rect x="48" y="48" width="1184" height="624" rx="28" fill="#FFFFFF" stroke="#D8D5CD" stroke-width="3"/>
  <circle cx="180" cy="180" r="72" fill="${color}" opacity="0.92"/>
  <text x="180" y="194" text-anchor="middle" font-family="Arial, 'Microsoft YaHei', sans-serif" font-size="44" font-weight="700" fill="white">AI</text>
  <text x="300" y="170" font-family="Arial, 'Microsoft YaHei', sans-serif" font-size="52" font-weight="700" fill="#1F2937">${escapeSvgText(ownerName)}</text>
  <text x="300" y="235" font-family="Arial, 'Microsoft YaHei', sans-serif" font-size="34" fill="#4B5563">${escapeSvgText(label)}</text>
  <line x1="300" y1="290" x2="1080" y2="290" stroke="#E5E1D8" stroke-width="4"/>
  <text x="300" y="365" font-family="Arial, 'Microsoft YaHei', sans-serif" font-size="28" fill="#374151">Mock 标准图资产</text>
  <text x="300" y="420" font-family="Arial, 'Microsoft YaHei', sans-serif" font-size="24" fill="#6B7280">用于零成本流程验证，后续可替换为真实图片模型输出。</text>
  <rect x="300" y="480" width="460" height="96" rx="18" fill="${color}" opacity="0.1"/>
  <text x="330" y="540" font-family="Arial, 'Microsoft YaHei', sans-serif" font-size="26" font-weight="700" fill="${color}">一致性资产位已锁定</text>
</svg>`;
}

function getSlotLabel(slotKey: VisualAssetSlotKey): string {
  return [...CHARACTER_SLOTS, ...SCENE_SLOTS, ...PROP_SLOTS].find((slot) => slot.slotKey === slotKey)?.label || slotKey;
}

export async function generateMockVisualAssets(projectId: string, targetSlotId?: string): Promise<VisualAssetLibrary> {
  const [project] = await db.select().from(projects).where(eq(projects.id, projectId));
  if (!project) throw new Error("Project not found");
  const worldSetting = parseWorldSetting(project.worldSetting);
  const existingRecords = Array.isArray(worldSetting.visualAssets) ? worldSetting.visualAssets : [];
  const library = await loadVisualAssetLibrary(projectId);
  const targets = library.slots.filter((slot) =>
    slot.status === "MISSING" &&
    (!targetSlotId || slot.id === targetSlotId),
  );
  if (!targets.length) return library;

  const uploadDir = process.env.UPLOAD_DIR || "./uploads";
  const dir = path.join(uploadDir, "visual-assets", projectId);
  fs.mkdirSync(dir, { recursive: true });

  const nextRecords = existingRecords.filter((record) => !targets.some((slot) => slot.id === recordKey(record.ownerType, record.ownerId, record.slotKey)));
  for (const slot of targets) {
    const filename = `${slot.ownerType}-${slot.ownerId}-${slot.slotKey}.svg`.replace(/[^a-zA-Z0-9\u4e00-\u9fff_.-]/g, "_");
    const filePath = path.join(dir, filename);
    fs.writeFileSync(filePath, mockSvg(slot.ownerName, slot.label, slot.ownerType), "utf8");
    nextRecords.push({
      id: slot.id,
      ownerType: slot.ownerType,
      ownerId: slot.ownerId,
      slotKey: slot.slotKey,
      filePath,
      generatedAt: new Date().toISOString(),
      source: "mock",
    });

    if (slot.ownerType === "character" && slot.slotKey === "portrait") {
      await db.update(characters)
        .set({ referenceImage: filePath })
        .where(and(eq(characters.projectId, projectId), eq(characters.id, slot.ownerId)));
    }
  }

  await db.update(projects)
    .set({
      worldSetting: JSON.stringify({ ...worldSetting, visualAssets: nextRecords }, null, 2),
      updatedAt: new Date(),
    })
    .where(eq(projects.id, projectId));

  return loadVisualAssetLibrary(projectId);
}

export { getSlotLabel };
