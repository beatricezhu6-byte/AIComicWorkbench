import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  agents,
  creditAccounts,
  creditTransactions,
  modelUsageRecords,
  paymentOrders,
  projects,
  promptPresets,
  promptTemplates,
  reworkRequests,
  userActivities,
  users,
} from "@/lib/db/schema";
import { id as genId } from "@/lib/id";

export interface LocalUserProfile {
  id: string;
  name: string;
  phone: string;
  email: string;
  passwordHash: string;
  role: "user" | "admin";
  status: "active" | "disabled";
  createdAt: Date;
  updatedAt: Date;
}

function displayName(userId: string) {
  if (userId === "admin") return "管理员";
  return `用户 ${userId.slice(-6).toUpperCase()}`;
}

export function hashPassword(password: string) {
  return crypto.createHash("sha256").update(`aicb:${password}`).digest("hex");
}

export function verifyPassword(password: string, passwordHash: string) {
  return Boolean(passwordHash) && hashPassword(password.trim()) === passwordHash;
}

export function toPublicUser(user: LocalUserProfile) {
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    email: user.email,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export async function ensureLocalUser(params: {
  userId?: string | null;
  role?: "user" | "admin";
  name?: string;
  phone?: string;
  email?: string;
  password?: string;
}): Promise<LocalUserProfile> {
  const id = params.userId?.trim() || genId();
  const existing = await db.query.users.findFirst({
    where: eq(users.id, id),
  });
  const now = new Date();

  if (existing) return existing;

  const [created] = await db
    .insert(users)
    .values({
      id,
      name: params.name?.trim() || displayName(id),
      phone: params.phone?.trim() || "",
      email: params.email?.trim() || "",
      passwordHash: params.password ? hashPassword(params.password) : "",
      role: params.role ?? "user",
      status: "active",
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  return created;
}

export async function authenticateOrCreateUser(params: {
  phone: string;
  password: string;
  name?: string;
}) {
  const phone = params.phone.trim();
  const password = params.password.trim();
  if (!phone) throw new Error("请输入手机号或账号");
  if (password.length < 4) throw new Error("密码至少 4 位");

  const existing = await db.query.users.findFirst({
    where: eq(users.phone, phone),
  });
  const passwordHash = hashPassword(password);

  if (existing) {
    if (!existing.passwordHash) {
      await db.update(users)
        .set({ passwordHash, updatedAt: new Date() })
        .where(eq(users.id, existing.id));
      return { ...existing, passwordHash };
    }
    if (existing.passwordHash !== passwordHash) throw new Error("账号或密码不正确");
    if (existing.status !== "active") throw new Error("账号已停用");
    return existing;
  }

  return ensureLocalUser({
    role: "user",
    phone,
    name: params.name || `客户 ${phone.slice(-4)}`,
    password,
  });
}

export async function migrateAnonymousUserData(params: {
  fromUserId?: string | null;
  toUserId: string;
}) {
  const fromUserId = params.fromUserId?.trim();
  const toUserId = params.toUserId.trim();
  if (!fromUserId || !toUserId || fromUserId === toUserId || fromUserId === "admin") {
    return { migrated: false };
  }

  const now = new Date();
  await Promise.all([
    db.update(projects).set({ userId: toUserId, updatedAt: now }).where(eq(projects.userId, fromUserId)),
    db.update(promptTemplates).set({ userId: toUserId, updatedAt: now }).where(eq(promptTemplates.userId, fromUserId)),
    db.update(promptPresets).set({ userId: toUserId }).where(eq(promptPresets.userId, fromUserId)),
    db.update(agents).set({ userId: toUserId, updatedAt: now }).where(eq(agents.userId, fromUserId)),
    db.update(creditTransactions).set({ userId: toUserId }).where(eq(creditTransactions.userId, fromUserId)),
    db.update(paymentOrders).set({ userId: toUserId }).where(eq(paymentOrders.userId, fromUserId)),
    db.update(modelUsageRecords).set({ userId: toUserId }).where(eq(modelUsageRecords.userId, fromUserId)),
    db.update(reworkRequests).set({ userId: toUserId, updatedAt: now }).where(eq(reworkRequests.userId, fromUserId)),
    db.update(userActivities).set({ userId: toUserId }).where(eq(userActivities.userId, fromUserId)),
  ]);

  const guestAccount = await db.query.creditAccounts.findFirst({
    where: eq(creditAccounts.userId, fromUserId),
  });
  if (guestAccount) {
    const account = await db.query.creditAccounts.findFirst({
      where: eq(creditAccounts.userId, toUserId),
    });
    if (account) {
      await db
        .update(creditAccounts)
        .set({
          balanceCredits: account.balanceCredits + guestAccount.balanceCredits,
          lifetimePurchasedCredits: account.lifetimePurchasedCredits + guestAccount.lifetimePurchasedCredits,
          lifetimeSpentCredits: account.lifetimeSpentCredits + guestAccount.lifetimeSpentCredits,
          lifetimeRefundedCredits: account.lifetimeRefundedCredits + guestAccount.lifetimeRefundedCredits,
          updatedAt: now,
        })
        .where(eq(creditAccounts.userId, toUserId));
      await db.delete(creditAccounts).where(eq(creditAccounts.userId, fromUserId));
    } else {
      await db
        .update(creditAccounts)
        .set({ userId: toUserId, updatedAt: now })
        .where(eq(creditAccounts.userId, fromUserId));
    }
  }

  return { migrated: true };
}

export async function updateLocalUserProfile(params: {
  userId: string;
  name?: string;
  phone?: string;
  email?: string;
}) {
  const existing = await ensureLocalUser({ userId: params.userId });
  const [updated] = await db
    .update(users)
    .set({
      name: params.name?.trim() || existing.name,
      phone: params.phone?.trim() ?? existing.phone,
      email: params.email?.trim() ?? existing.email,
      updatedAt: new Date(),
    })
    .where(eq(users.id, params.userId))
    .returning();
  return updated;
}

export async function updateLocalUserPassword(params: {
  userId: string;
  currentPassword?: string;
  nextPassword: string;
  allowWithoutCurrent?: boolean;
}) {
  const nextPassword = params.nextPassword.trim();
  if (nextPassword.length < 6) throw new Error("新密码至少 6 位");

  const existing = await ensureLocalUser({ userId: params.userId });
  if (existing.passwordHash && !params.allowWithoutCurrent && !verifyPassword(params.currentPassword ?? "", existing.passwordHash)) {
    throw new Error("当前密码不正确");
  }

  const [updated] = await db
    .update(users)
    .set({
      passwordHash: hashPassword(nextPassword),
      updatedAt: new Date(),
    })
    .where(eq(users.id, params.userId))
    .returning();
  return updated;
}

export async function listLocalUsers(): Promise<LocalUserProfile[]> {
  return db.select().from(users);
}
