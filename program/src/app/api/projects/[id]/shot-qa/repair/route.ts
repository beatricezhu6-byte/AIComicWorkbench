import { NextResponse } from "next/server";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { repairProjectShotQa } from "@/lib/production-bible/shot-qa";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: projectId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = await request.json().catch(() => ({})) as { shotId?: string };
  const result = await repairProjectShotQa(projectId, body.shotId);
  return NextResponse.json(result);
}
