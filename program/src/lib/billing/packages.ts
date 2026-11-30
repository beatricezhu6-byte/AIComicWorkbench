export interface RechargePackage {
  id: "starter" | "creator" | "studio";
  name: string;
  credits: number;
  bonusCredits: number;
  priceCents: number;
  priceLabel: string;
  description: string;
}

export const RECHARGE_PACKAGES: RechargePackage[] = [
  {
    id: "starter",
    name: "体验包",
    credits: 500,
    bonusCredits: 0,
    priceCents: 4900,
    priceLabel: "¥49",
    description: "适合试跑短剧本和单集样片。",
  },
  {
    id: "creator",
    name: "创作者包",
    credits: 1500,
    bonusCredits: 200,
    priceCents: 12900,
    priceLabel: "¥129",
    description: "适合连续制作多集内容。",
  },
  {
    id: "studio",
    name: "工作室包",
    credits: 5000,
    bonusCredits: 1000,
    priceCents: 39900,
    priceLabel: "¥399",
    description: "适合批量项目和团队交付。",
  },
];

export function getRechargePackage(packageId: string): RechargePackage | null {
  return RECHARGE_PACKAGES.find((item) => item.id === packageId) ?? null;
}
