import path from "node:path";
import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { dialogues, shots } from "@/lib/db/schema";
import { resolveTTSProvider } from "@/lib/ai/provider-factory";
import type { ModelConfigPayload } from "@/lib/ai/provider-factory";
import type { Task } from "@/lib/task-queue";

type VoiceGeneratePayload = {
  projectId: string;
  episodeId?: string;
  shotId?: string;
  userId?: string;
  modelConfig?: ModelConfigPayload;
};

async function resolveDialogueRows(payload: VoiceGeneratePayload) {
  if (payload.shotId) {
    return db
      .select({
        id: dialogues.id,
        text: dialogues.text,
        sequence: dialogues.sequence,
        shotId: dialogues.shotId,
        shotSequence: shots.sequence,
      })
      .from(dialogues)
      .innerJoin(shots, eq(dialogues.shotId, shots.id))
      .where(eq(dialogues.shotId, payload.shotId))
      .orderBy(asc(shots.sequence), asc(dialogues.sequence));
  }

  const shotRows = await db
    .select({ id: shots.id })
    .from(shots)
    .where(eq(payload.episodeId ? shots.episodeId : shots.projectId, payload.episodeId ?? payload.projectId));

  if (shotRows.length === 0) return [];

  return db
    .select({
      id: dialogues.id,
      text: dialogues.text,
      sequence: dialogues.sequence,
      shotId: dialogues.shotId,
      shotSequence: shots.sequence,
    })
    .from(dialogues)
    .innerJoin(shots, eq(dialogues.shotId, shots.id))
    .where(inArray(dialogues.shotId, shotRows.map((shot) => shot.id)))
    .orderBy(asc(shots.sequence), asc(dialogues.sequence));
}

export async function handleVoiceGenerate(task: Task) {
  const payload = task.payload as VoiceGeneratePayload;
  const uploadDir = path.join(process.env.UPLOAD_DIR || "./uploads", "projects", payload.projectId);
  const tts = resolveTTSProvider(payload.modelConfig, uploadDir);
  const dialogueRows = await resolveDialogueRows(payload);

  if (dialogueRows.length === 0) {
    return { generated: 0, audioFiles: [] };
  }

  const audioFiles: Array<{ dialogueId: string; audioUrl: string }> = [];
  for (const dialogue of dialogueRows) {
    const audioUrl = await tts.generateSpeech(dialogue.text, {
      voice: "mock-default",
      format: "wav",
      durationSeconds: Math.max(1, Math.min(12, Math.ceil(dialogue.text.length / 8))),
    });

    await db
      .update(dialogues)
      .set({ audioUrl })
      .where(eq(dialogues.id, dialogue.id));

    audioFiles.push({ dialogueId: dialogue.id, audioUrl });
  }

  return {
    generated: audioFiles.length,
    audioFiles,
  };
}
