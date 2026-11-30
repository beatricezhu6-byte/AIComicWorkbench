import { describe, expect, it } from "vitest";
import { buildCreditForecast, centsToCredits, formatCredits, formatCreditsFromCents } from "./credits";

describe("credit display helpers", () => {
  it("converts internal cents into rounded user credits", () => {
    expect(centsToCredits(0)).toBe(0);
    expect(centsToCredits(1)).toBe(1);
    expect(centsToCredits(99)).toBe(10);
  });

  it("formats credits without exposing money symbols", () => {
    expect(formatCreditsFromCents(1234)).toBe("124 积分");
    expect(formatCredits(88)).toBe("88 积分");
  });

  it("builds a user-facing credit forecast", () => {
    expect(buildCreditForecast({
      estimatedSpendCents: 100,
      minimumQuoteCents: 250,
      suggestedQuoteCents: 500,
      safetyPercent: 80,
    })).toEqual({
      estimatedUseCredits: 10,
      minimumDeliveryCredits: 25,
      suggestedDeliveryCredits: 50,
      safetyPercent: 80,
    });
  });
});
