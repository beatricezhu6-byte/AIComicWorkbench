import { NextResponse } from "next/server";
import { logUserActivity } from "@/lib/admin/activity";
import { createPaymentOrder, listUserPaymentOrders } from "@/lib/billing/orders";
import { getRechargePackage, RECHARGE_PACKAGES } from "@/lib/billing/packages";
import { getUserIdFromRequest } from "@/lib/get-user-id";

export async function GET(request: Request) {
  const userId = getUserIdFromRequest(request);
  const orders = userId ? await listUserPaymentOrders(userId, 20) : [];
  return NextResponse.json({ packages: RECHARGE_PACKAGES, orders });
}

export async function POST(request: Request) {
  const userId = getUserIdFromRequest(request);
  if (!userId) return NextResponse.json({ error: "缺少用户身份" }, { status: 401 });

  const body = await request.json().catch(() => ({})) as Partial<{ packageId: string }>;
  const selected = body.packageId ? getRechargePackage(body.packageId) : null;
  if (!selected) return NextResponse.json({ error: "请选择充值套餐" }, { status: 400 });

  const order = await createPaymentOrder({
    userId,
    selected,
    paymentMode: "manual",
    note: "本地手动确认订单，正式支付接入前不会自动到账",
  });

  await logUserActivity({
    userId,
    type: "billing.order.create",
    title: "用户提交充值订单",
    detail: `${selected.name} / ${selected.priceLabel} / ${order.totalCredits} 积分`,
    metadata: {
      orderId: order.id,
      packageId: selected.id,
      priceLabel: selected.priceLabel,
      totalCredits: order.totalCredits,
      status: order.status,
    },
  });

  return NextResponse.json({ order, package: selected }, { status: 201 });
}
