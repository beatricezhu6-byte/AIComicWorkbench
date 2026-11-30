import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { projects } from "@/lib/db/schema";
import { desc, eq } from "drizzle-orm";
import { id as genId } from "@/lib/id";
import { getUserIdFromRequest } from "@/lib/get-user-id";
import { logUserActivity } from "@/lib/admin/activity";

export async function GET(request: Request) {
  const userId = getUserIdFromRequest(request);
  const allProjects = await db
    .select()
    .from(projects)
    .where(eq(projects.userId, userId))
    .orderBy(desc(projects.createdAt));
  return NextResponse.json(allProjects);
}

export async function POST(request: Request) {
  const userId = getUserIdFromRequest(request);
  const body = (await request.json()) as {
    title: string;
    script?: string;
    idea?: string;
    targetDuration?: number;
  };
  const id = genId();

  const [project] = await db
    .insert(projects)
    .values({
      id,
      userId,
      title: body.title,
      script: body.script || "",
      idea: body.idea || "",
      targetDuration: body.targetDuration || 0,
    })
    .returning();

  await logUserActivity({
    userId,
    projectId: project.id,
    type: "project.create",
    title: "创建项目",
    detail: project.title,
    metadata: {
      hasScript: Boolean(body.script?.trim()),
      targetDuration: body.targetDuration || 0,
    },
  });

  return NextResponse.json(project, { status: 201 });
}
