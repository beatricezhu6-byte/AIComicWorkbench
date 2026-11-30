import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/auth/role";
import { getUserIdFromRequest } from "@/lib/get-user-id";
import { loadProjectDeliveryManifest } from "@/lib/delivery/project-delivery";
import type { DeliveryPackageManifest } from "@/lib/delivery/project-delivery";

function sanitizeDeliveryForUser(manifest: DeliveryPackageManifest): DeliveryPackageManifest {
  return {
    ...manifest,
    quote: {
      ...manifest.quote,
      estimatedRealSpendCents: 0,
      minimumQuoteCents: 0,
      suggestedQuoteCents: 0,
      expectedGrossProfitCents: 0,
      assumptions: [],
    },
  };
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: projectId } = await params;
  const userId = getUserIdFromRequest(request);
  const manifest = await loadProjectDeliveryManifest(projectId, userId);
  if (!manifest) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json(isAdminRequest(request) ? manifest : sanitizeDeliveryForUser(manifest));
}
