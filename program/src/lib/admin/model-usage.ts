import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { modelUsageRecords, projects } from "@/lib/db/schema";
import { id as genId } from "@/lib/id";
import type { ModelChannel } from "./system-config";

export interface ModelUsageEntry {
  id: string;
  userId: string;
  projectId: string | null;
  projectTitle: string | null;
  episodeId: string | null;
  channel: ModelChannel;
  provider: string;
  modelId: string;
  operation: string;
  status: "planned" | "success" | "failed";
  units: number;
  estimatedCostCents: number;
  actualCostCents: number;
  creditsCharged: number;
  metadata: string;
  error: string;
  createdAt: Date;
}

export async function recordModelUsage(params: {
  userId: string;
  projectId?: string | null;
  episodeId?: string | null;
  channel: ModelChannel;
  provider: string;
  modelId: string;
  operation: string;
  status?: "planned" | "success" | "failed";
  units?: number;
  estimatedCostCents?: number;
  actualCostCents?: number;
  creditsCharged?: number;
  metadata?: Record<string, unknown>;
  error?: string;
}) {
  const [record] = await db
    .insert(modelUsageRecords)
    .values({
      id: genId(),
      userId: params.userId,
      projectId: params.projectId ?? null,
      episodeId: params.episodeId ?? null,
      channel: params.channel,
      provider: params.provider,
      modelId: params.modelId,
      operation: params.operation,
      status: params.status ?? "planned",
      units: Math.max(0, Math.floor(params.units ?? 0)),
      estimatedCostCents: Math.max(0, Math.floor(params.estimatedCostCents ?? 0)),
      actualCostCents: Math.max(0, Math.floor(params.actualCostCents ?? 0)),
      creditsCharged: Math.max(0, Math.floor(params.creditsCharged ?? 0)),
      metadata: params.metadata ? JSON.stringify(params.metadata) : "",
      error: params.error ?? "",
      createdAt: new Date(),
    })
    .returning();
  return record;
}

export async function listModelUsage(limit = 80): Promise<ModelUsageEntry[]> {
  return db
    .select({
      id: modelUsageRecords.id,
      userId: modelUsageRecords.userId,
      projectId: modelUsageRecords.projectId,
      projectTitle: projects.title,
      episodeId: modelUsageRecords.episodeId,
      channel: modelUsageRecords.channel,
      provider: modelUsageRecords.provider,
      modelId: modelUsageRecords.modelId,
      operation: modelUsageRecords.operation,
      status: modelUsageRecords.status,
      units: modelUsageRecords.units,
      estimatedCostCents: modelUsageRecords.estimatedCostCents,
      actualCostCents: modelUsageRecords.actualCostCents,
      creditsCharged: modelUsageRecords.creditsCharged,
      metadata: modelUsageRecords.metadata,
      error: modelUsageRecords.error,
      createdAt: modelUsageRecords.createdAt,
    })
    .from(modelUsageRecords)
    .leftJoin(projects, eq(modelUsageRecords.projectId, projects.id))
    .orderBy(desc(modelUsageRecords.createdAt))
    .limit(limit);
}

export async function summarizeModelUsage() {
  const records = await listModelUsage(500);
  return {
    estimatedCostCents: records.reduce((sum, item) => sum + item.estimatedCostCents, 0),
    actualCostCents: records.reduce((sum, item) => sum + item.actualCostCents, 0),
    creditsCharged: records.reduce((sum, item) => sum + item.creditsCharged, 0),
    failedCount: records.filter((item) => item.status === "failed").length,
  };
}
