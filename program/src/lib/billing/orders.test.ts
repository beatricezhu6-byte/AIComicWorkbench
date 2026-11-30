import { beforeEach, describe, expect, it, vi } from "vitest";

describe("payment orders", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("DATABASE_URL", `file:./data/test-orders-${Date.now()}-${Math.random()}.db`);
  });

  it("creates a pending order and credits the user only after confirmation", async () => {
    const [{ runMigrations }, { ensureCreditAccount, loadUserBilling }, { createPaymentOrder, confirmPaymentOrder }, { getRechargePackage }] = await Promise.all([
      import("@/lib/db"),
      import("./ledger"),
      import("./orders"),
      import("./packages"),
    ]);

    runMigrations();
    const userId = "order_user_1";
    const before = await ensureCreditAccount(userId);
    const selected = getRechargePackage("starter");
    expect(selected).not.toBeNull();

    const order = await createPaymentOrder({ userId, selected: selected! });
    const pendingBilling = await loadUserBilling(userId);
    expect(order.status).toBe("pending");
    expect(pendingBilling.account.balanceCredits).toBe(before.balanceCredits);

    const paid = await confirmPaymentOrder(order.id);
    const paidBilling = await loadUserBilling(userId);
    expect(paid.status).toBe("paid");
    expect(paidBilling.account.balanceCredits).toBe(before.balanceCredits + order.totalCredits);

    await confirmPaymentOrder(order.id);
    const afterRepeat = await loadUserBilling(userId);
    expect(afterRepeat.account.balanceCredits).toBe(paidBilling.account.balanceCredits);
  });
});
