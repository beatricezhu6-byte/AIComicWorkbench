import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { projects, userActivities } from "@/lib/db/schema";
import { id as genId } from "@/lib/id";

export interface UserActivityEntry {
  id: string;
  userId: string;
  projectId: string | null;
  projectTitle: string | null;
  type: string;
  title: string;
  detail: string;
  metadata: string;
  createdAt: Date;
}

export async function logUserActivity(params: {
  userId: string;
  projectId?: string | null;
  type: string;
  title: string;
  detail?: string;
  metadata?: Record<string, unknown>;
}) {
  await db.insert(userActivities).values({
    id: genId(),
    userId: params.userId,
    projectId: params.projectId ?? null,
    type: params.type,
    title: params.title,
    detail: params.detail ?? "",
    metadata: params.metadata ? JSON.stringify(params.metadata) : "",
    createdAt: new Date(),
  });
}

export async function listAdminActivities(limit = 80): Promise<UserActivityEntry[]> {
  return db
    .select({
      id: userActivities.id,
      userId: userActivities.userId,
      projectId: userActivities.projectId,
      projectTitle: projects.title,
      type: userActivities.type,
      title: userActivities.title,
      detail: userActivities.detail,
      metadata: userActivities.metadata,
      createdAt: userActivities.createdAt,
    })
    .from(userActivities)
    .leftJoin(projects, eq(userActivities.projectId, projects.id))
    .orderBy(desc(userActivities.createdAt))
    .limit(limit);
}
