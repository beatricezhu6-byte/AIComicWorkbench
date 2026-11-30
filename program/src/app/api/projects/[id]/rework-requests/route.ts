import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { projects, reworkRequests } from "@/lib/db/schema";
import { getUserIdFromRequest } from "@/lib/get-user-id";
import { id as genId } from "@/lib/id";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: projectId } = await params;
  const userId = getUserIdFromRequest(request);
  if (!userId) return NextResponse.json({ error: "Missing user" }, { status: 401 });

  const [project] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)));
  if (!project) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await request.json().catch(() => ({})) as Partial<{ message: string }>;
  const message = body.message?.trim() || "客户提交修改需求，请人工复核。";
  const now = new Date();
  const [created] = await db.insert(reworkRequests).values({
    id: genId(),
    userId,
    projectId,
    message,
    status: "open",
    createdAt: now,
    updatedAt: now,
  }).returning();

  return NextResponse.json(created);
}
