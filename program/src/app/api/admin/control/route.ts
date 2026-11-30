import { NextResponse } from "next/server";
import { listAdminActivities, logUserActivity } from "@/lib/admin/activity";
import { listModelUsage, summarizeModelUsage } from "@/lib/admin/model-usage";
import { loadPublicModelApiConfigs, saveModelApiConfigs } from "@/lib/admin/system-config";
import { isAdminRequest } from "@/lib/auth/role";
import { listLocalUsers } from "@/lib/auth/users";
import { loadAdminFinanceDashboard } from "@/lib/billing/ledger";
import { confirmPaymentOrder, listPaymentOrders } from "@/lib/billing/orders";
import { db } from "@/lib/db";
import { creditAccounts } from "@/lib/db/schema";

export async function GET(request: Request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ error: "需要管理员登录" }, { status: 403 });
  }

  const [configs, activities, finance, users, orders, accounts, modelUsage, modelUsageSummary] = await Promise.all([
    loadPublicModelApiConfigs(),
    listAdminActivities(120),
    loadAdminFinanceDashboard(),
    listLocalUsers(),
    listPaymentOrders(80),
    db.select().from(creditAccounts),
    listModelUsage(80),
    summarizeModelUsage(),
  ]);

  const accountByUser = new Map(accounts.map((account) => [account.userId, account]));

  return NextResponse.json({
    configs,
    activities,
    finance: finance.summary,
    users: users.map((user) => {
      const account = accountByUser.get(user.id);
      return {
        ...user,
        balanceCredits: account?.balanceCredits ?? 0,
        lifetimePurchasedCredits: account?.lifetimePurchasedCredits ?? 0,
        lifetimeSpentCredits: account?.lifetimeSpentCredits ?? 0,
      };
    }),
    orders,
    modelUsage,
    modelUsageSummary,
  });
}

export async function POST(request: Request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ error: "需要管理员登录" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    action?: "saveConfigs" | "confirmOrder";
    configs?: Parameters<typeof saveModelApiConfigs>[0];
    orderId?: string;
  };

  if (body.action === "confirmOrder") {
    if (!body.orderId) return NextResponse.json({ error: "缺少订单 ID" }, { status: 400 });
    const order = await confirmPaymentOrder(body.orderId);
    await logUserActivity({
      userId: "admin",
      type: "billing.order.confirm",
      title: "管理员确认订单到账",
      detail: `${order.packageName} / ${order.totalCredits} 积分`,
      metadata: { orderId: order.id, targetUserId: order.userId },
    });
    return NextResponse.json({
      order,
      orders: await listPaymentOrders(80),
      activities: await listAdminActivities(120),
      finance: (await loadAdminFinanceDashboard()).summary,
      modelUsage: await listModelUsage(80),
      modelUsageSummary: await summarizeModelUsage(),
    });
  }

  if (!Array.isArray(body.configs)) {
    return NextResponse.json({ error: "缺少 API 配置" }, { status: 400 });
  }

  const configs = await saveModelApiConfigs(body.configs);
  await logUserActivity({
    userId: "admin",
    type: "admin.config.update",
    title: "管理员更新 API 配置",
    detail: "模型/API 配置已保存",
    metadata: {
      channels: configs.map((item) => ({
        channel: item.channel,
        provider: item.provider,
        modelId: item.modelId,
        enabled: item.enabled,
      })),
    },
  });

  return NextResponse.json({
    configs,
    activities: await listAdminActivities(120),
  });
}
