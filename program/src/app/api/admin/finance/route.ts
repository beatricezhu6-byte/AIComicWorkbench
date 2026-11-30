import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/auth/role";
import { loadAdminFinanceDashboard, postCreditTransaction } from "@/lib/billing/ledger";

export async function GET(request: Request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ error: "需要管理员登录" }, { status: 403 });
  }
  return NextResponse.json(await loadAdminFinanceDashboard());
}

export async function POST(request: Request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ error: "需要管理员登录" }, { status: 403 });
  }
  const body = (await request.json().catch(() => ({}))) as Partial<{
    userId: string;
    amountCredits: number;
    reason: string;
  }>;
  if (!body.userId || !Number.isFinite(body.amountCredits) || Number(body.amountCredits) <= 0) {
    return NextResponse.json({ error: "请输入用户和充值积分" }, { status: 400 });
  }
  await postCreditTransaction({
    userId: body.userId,
    type: "purchase",
    amountCredits: Number(body.amountCredits),
    reason: body.reason || "管理员手动充值",
  });
  return NextResponse.json(await loadAdminFinanceDashboard());
}
