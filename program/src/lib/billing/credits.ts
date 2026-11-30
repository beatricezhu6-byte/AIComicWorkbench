const CENTS_PER_CREDIT = 10;

export interface CreditForecast {
  estimatedUseCredits: number;
  minimumDeliveryCredits: number;
  suggestedDeliveryCredits: number;
  safetyPercent: number;
}

export function centsToCredits(cents: number): number {
  if (!Number.isFinite(cents) || cents <= 0) return 0;
  return Math.max(1, Math.ceil(cents / CENTS_PER_CREDIT));
}

export function formatCreditsFromCents(cents: number): string {
  return `${centsToCredits(cents).toLocaleString("zh-CN")} 积分`;
}

export function formatCredits(credits: number): string {
  return `${Math.max(0, credits).toLocaleString("zh-CN")} 积分`;
}

export function buildCreditForecast(params: {
  estimatedSpendCents: number;
  minimumQuoteCents: number;
  suggestedQuoteCents: number;
  safetyPercent: number;
}): CreditForecast {
  return {
    estimatedUseCredits: centsToCredits(params.estimatedSpendCents),
    minimumDeliveryCredits: centsToCredits(params.minimumQuoteCents),
    suggestedDeliveryCredits: centsToCredits(params.suggestedQuoteCents),
    safetyPercent: params.safetyPercent,
  };
}
