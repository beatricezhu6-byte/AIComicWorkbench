import { NextResponse } from "next/server";
import { getUserIdFromRequest } from "@/lib/get-user-id";
import { loadUserBilling } from "@/lib/billing/ledger";

export async function GET(request: Request) {
  const userId = getUserIdFromRequest(request);
  if (!userId) return NextResponse.json({ error: "Missing user" }, { status: 401 });
  return NextResponse.json(await loadUserBilling(userId));
}
