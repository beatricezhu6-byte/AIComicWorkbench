import { describe, expect, it } from "vitest";
import { estimateOfflineRunCredits } from "./ledger";

describe("billing run estimate", () => {
  it("charges a small base amount per episode and extra for rework risk", () => {
    expect(estimateOfflineRunCredits(0, 0)).toBe(10);
    expect(estimateOfflineRunCredits(2, 3, 5, 4)).toBe(60);
  });
});
