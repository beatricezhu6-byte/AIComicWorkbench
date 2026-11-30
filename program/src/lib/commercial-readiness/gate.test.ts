import { describe, expect, it } from "vitest";
import { buildCommercialReadinessGate } from "./gate";

const readyParams = {
  episodes: 3,
  workbenchProgress: 92,
  assetScore: 90,
  visualScore: 100,
  visualBlockers: 0,
  shotQaScore: 90,
  shotQaBlockers: 0,
  deliveryReady: true,
  deliveryBlockers: 0,
  estimatedSpendCents: 3000,
  suggestedQuoteCents: 12000,
};

describe("buildCommercialReadinessGate", () => {
  it("allows paid model only when all hard gates pass", () => {
    const gate = buildCommercialReadinessGate(readyParams);

    expect(gate.paidModelAllowed).toBe(true);
    expect(gate.status).toBe("READY_FOR_PAID_MODEL");
    expect(gate.score).toBeGreaterThanOrEqual(85);
  });

  it("blocks paid model when standard images are missing", () => {
    const gate = buildCommercialReadinessGate({
      ...readyParams,
      visualScore: 70,
      visualBlockers: 2,
    });

    expect(gate.paidModelAllowed).toBe(false);
    expect(gate.status).toBe("BLOCKED");
    expect(gate.items.find((item) => item.id === "visual-assets")?.status).toBe("BLOCKED");
  });

  it("blocks paid model when shot qa has blockers", () => {
    const gate = buildCommercialReadinessGate({
      ...readyParams,
      shotQaScore: 82,
      shotQaBlockers: 1,
    });

    expect(gate.paidModelAllowed).toBe(false);
    expect(gate.items.find((item) => item.id === "shot-qa")?.status).toBe("BLOCKED");
  });

  it("warns when margin is thin but no production blocker remains", () => {
    const gate = buildCommercialReadinessGate({
      ...readyParams,
      suggestedQuoteCents: 5000,
    });

    expect(gate.paidModelAllowed).toBe(false);
    expect(gate.status).toBe("OFFLINE_HARDENING_NEEDED");
    expect(gate.items.find((item) => item.id === "business")?.status).toBe("WARNING");
  });
});
