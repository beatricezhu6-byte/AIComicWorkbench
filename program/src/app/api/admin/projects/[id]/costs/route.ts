import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/auth/role";
import { loadCommercialReadinessGate } from "@/lib/commercial-readiness/gate";
import { loadProjectDeliveryManifest } from "@/lib/delivery/project-delivery";
import { loadProjectWorkbench } from "@/lib/episode-workflow";
import { getUserIdFromRequest } from "@/lib/get-user-id";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ error: "需要管理员登录" }, { status: 403 });
  }

  const { id: projectId } = await params;
  const userId = getUserIdFromRequest(request);
  const [workbench, delivery, gate] = await Promise.all([
    loadProjectWorkbench(projectId, userId),
    loadProjectDeliveryManifest(projectId, userId),
    loadCommercialReadinessGate(projectId, userId),
  ]);

  if (!workbench || !delivery || !gate) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({
    project: delivery.project,
    stats: workbench.stats,
    forecast: workbench.commercialForecast,
    quote: delivery.quote,
    readiness: {
      score: gate.score,
      status: gate.status,
      paidModelAllowed: gate.paidModelAllowed,
      nextAction: gate.nextAction,
      items: gate.items,
    },
  });
}
