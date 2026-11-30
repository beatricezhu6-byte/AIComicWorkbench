import crypto from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { creditAccounts, creditTransactions, projects } from "@/lib/db/schema";
import { estimateOfflineRunCredits as estimateByRules } from "./rules";

const TRIAL_GRANT_CREDITS = 1000;

export type CreditTransactionType = typeof creditTransactions.$inferSelect.type;

export interface CreditAccountSummary {
  userId: string;
  balanceCredits: number;
  lifetimePurchasedCredits: number;
  lifetimeSpentCredits: number;
  lifetimeRefundedCredits: number;
}

export interface CreditLedgerEntry {
  id: string;
  userId: string;
  projectId: string | null;
  projectTitle: string | null;
  type: CreditTransactionType;
  amountCredits: number;
  balanceAfterCredits: number;
  reason: string;
  status: "posted" | "failed";
  createdAt: Date;
}

export function estimateOfflineRunCredits(
  episodeCount: number,
  riskItems: number,
  shotCount = 0,
  dialogueCount = 0,
): number {
  return estimateByRules({ episodeCount, riskItems, shotCount, dialogueCount });
}

function txId() {
  return `ctx_${crypto.randomBytes(8).toString("hex")}`;
}

function now() {
  return new Date();
}

export async function ensureCreditAccount(userId: string): Promise<CreditAccountSummary> {
  const existing = await db.query.creditAccounts.findFirst({
    where: eq(creditAccounts.userId, userId),
  });
  if (existing) {
    return {
      userId: existing.userId,
      balanceCredits: existing.balanceCredits,
      lifetimePurchasedCredits: existing.lifetimePurchasedCredits,
      lifetimeSpentCredits: existing.lifetimeSpentCredits,
      lifetimeRefundedCredits: existing.lifetimeRefundedCredits,
    };
  }

  const createdAt = now();
  await db.insert(creditAccounts).values({
    userId,
    balanceCredits: TRIAL_GRANT_CREDITS,
    lifetimePurchasedCredits: 0,
    lifetimeSpentCredits: 0,
    lifetimeRefundedCredits: 0,
    createdAt,
    updatedAt: createdAt,
  });
  await db.insert(creditTransactions).values({
    id: txId(),
    userId,
    type: "grant",
    amountCredits: TRIAL_GRANT_CREDITS,
    balanceAfterCredits: TRIAL_GRANT_CREDITS,
    reason: "新用户试用积分",
    status: "posted",
    createdAt,
  });
  return {
    userId,
    balanceCredits: TRIAL_GRANT_CREDITS,
    lifetimePurchasedCredits: 0,
    lifetimeSpentCredits: 0,
    lifetimeRefundedCredits: 0,
  };
}

export async function postCreditTransaction(params: {
  userId: string;
  projectId?: string | null;
  type: CreditTransactionType;
  amountCredits: number;
  reason: string;
  status?: "posted" | "failed";
  metadata?: Record<string, unknown>;
}): Promise<CreditAccountSummary> {
  const amountCredits = Math.max(0, Math.floor(params.amountCredits));
  const account = await ensureCreditAccount(params.userId);
  const posted = params.status !== "failed";
  const isDebit = params.type === "debit";
  const isRefund = params.type === "refund";
  const isPurchase = params.type === "purchase";
  const nextBalance = posted
    ? isDebit
      ? account.balanceCredits - amountCredits
      : account.balanceCredits + amountCredits
    : account.balanceCredits;

  if (posted && isDebit && nextBalance < 0) {
    await postCreditTransaction({
      ...params,
      type: "failed_debit",
      status: "failed",
      reason: `${params.reason}：积分不足`,
    });
    throw new Error("积分不足，请先充值或降低本次生成范围。");
  }

  const updatedAt = now();
  await db
    .update(creditAccounts)
    .set({
      balanceCredits: nextBalance,
      lifetimePurchasedCredits: isPurchase && posted
        ? account.lifetimePurchasedCredits + amountCredits
        : account.lifetimePurchasedCredits,
      lifetimeSpentCredits: isDebit && posted ? account.lifetimeSpentCredits + amountCredits : account.lifetimeSpentCredits,
      lifetimeRefundedCredits: isRefund && posted
        ? account.lifetimeRefundedCredits + amountCredits
        : account.lifetimeRefundedCredits,
      updatedAt,
    })
    .where(eq(creditAccounts.userId, params.userId));

  await db.insert(creditTransactions).values({
    id: txId(),
    userId: params.userId,
    projectId: params.projectId ?? null,
    type: params.type,
    amountCredits,
    balanceAfterCredits: nextBalance,
    reason: params.reason,
    status: params.status ?? "posted",
    metadata: params.metadata ? JSON.stringify(params.metadata) : "",
    createdAt: updatedAt,
  });

  return ensureCreditAccount(params.userId);
}

export async function listCreditTransactions(userId: string, limit = 20): Promise<CreditLedgerEntry[]> {
  const rows = await db
    .select({
      id: creditTransactions.id,
      userId: creditTransactions.userId,
      projectId: creditTransactions.projectId,
      projectTitle: projects.title,
      type: creditTransactions.type,
      amountCredits: creditTransactions.amountCredits,
      balanceAfterCredits: creditTransactions.balanceAfterCredits,
      reason: creditTransactions.reason,
      status: creditTransactions.status,
      createdAt: creditTransactions.createdAt,
    })
    .from(creditTransactions)
    .leftJoin(projects, eq(creditTransactions.projectId, projects.id))
    .where(eq(creditTransactions.userId, userId))
    .orderBy(desc(creditTransactions.createdAt))
    .limit(limit);

  return rows;
}

export async function loadUserBilling(userId: string) {
  const account = await ensureCreditAccount(userId);
  const transactions = await listCreditTransactions(userId, 30);
  return { account, transactions };
}

export async function loadAdminFinanceDashboard() {
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  const [accounts, transactions] = await Promise.all([
    db.select().from(creditAccounts),
    db
      .select({
        id: creditTransactions.id,
        userId: creditTransactions.userId,
        projectId: creditTransactions.projectId,
        projectTitle: projects.title,
        type: creditTransactions.type,
        amountCredits: creditTransactions.amountCredits,
        balanceAfterCredits: creditTransactions.balanceAfterCredits,
        reason: creditTransactions.reason,
        status: creditTransactions.status,
        createdAt: creditTransactions.createdAt,
      })
      .from(creditTransactions)
      .leftJoin(projects, eq(creditTransactions.projectId, projects.id))
      .orderBy(desc(creditTransactions.createdAt))
      .limit(80),
  ]);
  const todayTransactions = transactions.filter((item) => item.createdAt >= since);
  const postedDebits = transactions.filter((item) => item.type === "debit" && item.status === "posted");
  const postedPurchases = transactions.filter((item) => item.type === "purchase" && item.status === "posted");
  const failedDebitsToday = todayTransactions.filter((item) => item.type === "failed_debit").length;

  return {
    summary: {
      userCount: accounts.length,
      totalBalanceCredits: accounts.reduce((sum, account) => sum + account.balanceCredits, 0),
      lifetimePurchasedCredits: accounts.reduce((sum, account) => sum + account.lifetimePurchasedCredits, 0),
      lifetimeSpentCredits: accounts.reduce((sum, account) => sum + account.lifetimeSpentCredits, 0),
      todayRevenueCredits: todayTransactions
        .filter((item) => item.type === "purchase" && item.status === "posted")
        .reduce((sum, item) => sum + item.amountCredits, 0),
      todaySpentCredits: todayTransactions
        .filter((item) => item.type === "debit" && item.status === "posted")
        .reduce((sum, item) => sum + item.amountCredits, 0),
      failedDebitsToday,
      projectedGrossCredits: postedPurchases.reduce((sum, item) => sum + item.amountCredits, 0)
        - postedDebits.reduce((sum, item) => sum + item.amountCredits, 0),
    },
    accounts: accounts
      .map((account) => ({
        userId: account.userId,
        balanceCredits: account.balanceCredits,
        lifetimePurchasedCredits: account.lifetimePurchasedCredits,
        lifetimeSpentCredits: account.lifetimeSpentCredits,
        lifetimeRefundedCredits: account.lifetimeRefundedCredits,
      }))
      .sort((a, b) => b.lifetimeSpentCredits - a.lifetimeSpentCredits),
    transactions,
  };
}

export async function loadProjectOwner(projectId: string): Promise<string | null> {
  const project = await db.query.projects.findFirst({
    where: eq(projects.id, projectId),
    columns: { userId: true },
  });
  return project?.userId ?? null;
}

export async function hasPostedDebit(params: {
  userId: string;
  projectId: string;
  reason: string;
}) {
  const existing = await db.query.creditTransactions.findFirst({
    where: and(
      eq(creditTransactions.userId, params.userId),
      eq(creditTransactions.projectId, params.projectId),
      eq(creditTransactions.type, "debit"),
      eq(creditTransactions.reason, params.reason),
      eq(creditTransactions.status, "posted"),
    ),
  });
  return Boolean(existing);
}
