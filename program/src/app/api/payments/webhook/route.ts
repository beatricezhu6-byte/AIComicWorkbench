import { NextResponse } from "next/server";
import { logUserActivity } from "@/lib/admin/activity";
import { confirmPaymentOrder } from "@/lib/billing/orders";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({})) as Partial<{
    orderId: string;
    provider: "manual" | "wechat" | "alipay";
    status: "paid" | "failed";
    eventId: string;
  }>;

  if (!body.orderId) {
    return NextResponse.json({ error: "缺少订单 ID" }, { status: 400 });
  }

  if (body.status && body.status !== "paid") {
    return NextResponse.json({ received: true, ignored: true });
  }

  const order = await confirmPaymentOrder(body.orderId);
  await logUserActivity({
    userId: "payment-webhook",
    type: "billing.order.webhook",
    title: "支付回调确认到账",
    detail: `${order.packageName} / ${order.totalCredits} 积分`,
    metadata: {
      orderId: order.id,
      targetUserId: order.userId,
      provider: body.provider ?? order.paymentMode,
      eventId: body.eventId ?? "",
    },
  });

  return NextResponse.json({ received: true, order });
}
