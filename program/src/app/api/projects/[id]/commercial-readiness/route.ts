import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/auth/role";
import { getUserIdFromRequest } from "@/lib/get-user-id";
import { loadCommercialReadinessGate, runOfflineHardening } from "@/lib/commercial-readiness/gate";
import type { CommercialReadinessGate } from "@/lib/commercial-readiness/gate";

function sanitizeGateForUser(gate: CommercialReadinessGate): CommercialReadinessGate {
  return {
    ...gate,
    items: gate.items.map((item) => item.id === "business"
      ? {
          ...item,
          label: "积分规则",
          detail: `预计消耗 ${gate.estimatedCredits.toLocaleString("zh-CN")} 积分，建议交付额度 ${gate.suggestedCredits.toLocaleString("zh-CN")} 积分。`,
          nextAction: item.status === "PASSED"
            ? "积分额度有足够安全空间。"
            : "先优化积分额度或降低调整风险。",
        }
      : item),
  };
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: projectId } = await params;
  const userId = getUserIdFromRequest(request);
  const gate = await loadCommercialReadinessGate(projectId, userId);
  if (!gate) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(isAdminRequest(request) ? gate : sanitizeGateForUser(gate));
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: projectId } = await params;
  const userId = getUserIdFromRequest(request);
  const result = await runOfflineHardening(projectId, userId);
  if (!result) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(isAdminRequest(request)
    ? result
    : { ...result, gate: sanitizeGateForUser(result.gate) });
}
