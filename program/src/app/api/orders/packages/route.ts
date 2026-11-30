import { NextResponse } from "next/server";
import { PRODUCTION_PACKAGES } from "@/lib/orders/packages";

export async function GET() {
  return NextResponse.json({ packages: PRODUCTION_PACKAGES });
}
