export interface BillingRule {
  id: "script_parse" | "storyboard" | "video" | "voice" | "rework";
  label: string;
  unit: string;
  credits: number;
  userVisible: boolean;
}

export const BILLING_RULES: BillingRule[] = [
  { id: "script_parse", label: "剧本解析", unit: "每个项目", credits: 0, userVisible: true },
  { id: "storyboard", label: "分镜制作", unit: "每集", credits: 10, userVisible: true },
  { id: "video", label: "视频生成", unit: "每个镜头", credits: 6, userVisible: true },
  { id: "voice", label: "配音合成", unit: "每段对白", credits: 1, userVisible: true },
  { id: "rework", label: "调整预留", unit: "每个风险项", credits: 2, userVisible: true },
];

export function getBillingRule(id: BillingRule["id"]): BillingRule {
  const rule = BILLING_RULES.find((item) => item.id === id);
  if (!rule) throw new Error(`Unknown billing rule: ${id}`);
  return rule;
}

export function estimateOfflineRunCredits(params: {
  episodeCount: number;
  shotCount?: number;
  dialogueCount?: number;
  riskItems: number;
}): number {
  const storyboard = Math.max(1, params.episodeCount) * getBillingRule("storyboard").credits;
  const video = Math.max(0, params.shotCount ?? 0) * getBillingRule("video").credits;
  const voice = Math.max(0, params.dialogueCount ?? 0) * getBillingRule("voice").credits;
  const rework = Math.max(0, params.riskItems) * getBillingRule("rework").credits;
  return storyboard + video + voice + rework;
}
