import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { paymentOrders } from "@/lib/db/schema";
import { id as genId } from "@/lib/id";
import { postCreditTransaction } from "./ledger";
import type { RechargePackage } from "./packages";

export type PaymentOrderStatus = typeof paymentOrders.$inferSelect.status;

export interface PaymentOrderEntry {
  id: string;
  userId: string;
  packageId: string;
  packageName: string;
  priceCents: number;
  credits: number;
  bonusCredits: number;
  totalCredits: number;
  status: PaymentOrderStatus;
  paymentMode: "manual" | "mock" | "wechat" | "alipay";
  note: string;
  createdAt: Date;
  paidAt: Date | null;
}

export async function createPaymentOrder(params: {
  userId: string;
  selected: RechargePackage;
  paymentMode?: "manual" | "mock" | "wechat" | "alipay";
  note?: string;
}): Promise<PaymentOrderEntry> {
  const now = new Date();
  const totalCredits = params.selected.credits + params.selected.bonusCredits;
  const [order] = await db
    .insert(paymentOrders)
    .values({
      id: genId(),
      userId: params.userId,
      packageId: params.selected.id,
      packageName: params.selected.name,
      priceCents: params.selected.priceCents,
      credits: params.selected.credits,
      bonusCredits: params.selected.bonusCredits,
      totalCredits,
      status: "pending",
      paymentMode: params.paymentMode ?? "manual",
      note: params.note ?? "",
      createdAt: now,
    })
    .returning();
  return order;
}

export async function listPaymentOrders(limit = 80): Promise<PaymentOrderEntry[]> {
  return db.select().from(paymentOrders).orderBy(desc(paymentOrders.createdAt)).limit(limit);
}

export async function listUserPaymentOrders(userId: string, limit = 20): Promise<PaymentOrderEntry[]> {
  return db
    .select()
    .from(paymentOrders)
    .where(eq(paymentOrders.userId, userId))
    .orderBy(desc(paymentOrders.createdAt))
    .limit(limit);
}

export async function confirmPaymentOrder(orderId: string): Promise<PaymentOrderEntry> {
  const existing = await db.query.paymentOrders.findFirst({
    where: eq(paymentOrders.id, orderId),
  });
  if (!existing) throw new Error("订单不存在");
  if (existing.status === "paid") return existing;
  if (existing.status !== "pending") throw new Error("订单状态不能确认到账");

  const paidAt = new Date();
  const [order] = await db
    .update(paymentOrders)
    .set({ status: "paid", paidAt })
    .where(eq(paymentOrders.id, orderId))
    .returning();

  await postCreditTransaction({
    userId: order.userId,
    type: "purchase",
    amountCredits: order.totalCredits,
    reason: `订单到账：${order.packageName}`,
    metadata: {
      orderId: order.id,
      packageId: order.packageId,
      priceCents: order.priceCents,
      paymentMode: order.paymentMode,
    },
  });

  return order;
}
