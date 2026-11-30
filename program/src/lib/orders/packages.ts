export interface ProductionPackage {
  id: "trial" | "standard" | "commercial";
  name: string;
  episodeLimit: number;
  quality: string;
  credits: number;
  reworkCredits: number;
  deliveryTime: string;
  description: string;
  features: string[];
}

export const PRODUCTION_PACKAGES: ProductionPackage[] = [
  {
    id: "trial",
    name: "试用样片",
    episodeLimit: 1,
    quality: "基础清晰度",
    credits: 120,
    reworkCredits: 20,
    deliveryTime: "约 30 分钟",
    description: "适合先看流程和样片效果。",
    features: ["1 集以内", "自动字幕", "基础配音", "预留 1 次轻量调整"],
  },
  {
    id: "standard",
    name: "标准漫剧",
    episodeLimit: 3,
    quality: "高清交付",
    credits: 480,
    reworkCredits: 80,
    deliveryTime: "约 2 小时",
    description: "适合正式测试一个短篇项目。",
    features: ["3 集以内", "角色一致性检查", "配音字幕", "调整额度预留"],
  },
  {
    id: "commercial",
    name: "商业批量",
    episodeLimit: 10,
    quality: "高清交付",
    credits: 1600,
    reworkCredits: 300,
    deliveryTime: "按项目排期",
    description: "适合批量制作和商业交付。",
    features: ["10 集以内", "完整质量闸门", "交付包", "更高调整额度"],
  },
];

export function getProductionPackage(packageId: string): ProductionPackage | null {
  return PRODUCTION_PACKAGES.find((item) => item.id === packageId) ?? null;
}
