import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { reworkRequests } from "@/lib/db/schema";
import { getUserIdFromRequest } from "@/lib/get-user-id";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; requestId: string }> },
) {
  const { id: projectId, requestId } = await params;
  const userId = getUserIdFromRequest(request);
  if (!userId) return NextResponse.json({ error: "Missing user" }, { status: 401 });

  const [existing] = await db
    .select({ id: reworkRequests.id, status: reworkRequests.status })
    .from(reworkRequests)
    .where(and(
      eq(reworkRequests.id, requestId),
      eq(reworkRequests.projectId, projectId),
      eq(reworkRequests.userId, userId),
    ));
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (existing.status !== "open") {
    return NextResponse.json({ error: "只能撤回待处理申请" }, { status: 400 });
  }

  await db.delete(reworkRequests).where(eq(reworkRequests.id, requestId));
  return NextResponse.json({ ok: true });
}
