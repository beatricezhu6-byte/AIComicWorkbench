import { NextResponse } from "next/server";
import { BILLING_RULES } from "@/lib/billing/rules";

export async function GET() {
  return NextResponse.json({
    rules: BILLING_RULES.filter((rule) => rule.userVisible),
  });
}
