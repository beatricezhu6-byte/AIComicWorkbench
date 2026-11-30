import { db } from "@/lib/db";
import { shots, projects, episodes, dialogues, characters } from "@/lib/db/schema";
import { and, eq, asc } from "drizzle-orm";
import { assembleVideo } from "@/lib/video/ffmpeg";
import { loadShotLegacyViewsBatch } from "@/lib/shot-asset-utils";
import type { Task } from "@/lib/task-queue";
import fs from "node:fs";
import path from "node:path";
import { id as genId } from "@/lib/id";

type TransitionType = "cut" | "dissolve" | "fade_in" | "fade_out" | "wipeleft" | "slideright" | "circleopen";

export async function handleVideoAssemble(task: Task) {
  const payload = task.payload as { projectId: string };

  const projectShots = await db
    .select()
    .from(shots)
    .where(task.episodeId ? and(eq(shots.projectId, payload.projectId), eq(shots.episodeId, task.episodeId)) : eq(shots.projectId, payload.projectId))
    .orderBy(asc(shots.sequence));

  // Load active video assets (keyframe_video / reference_video) for all shots
  // and surface them via the legacy view shape.
  const legacy = await loadShotLegacyViewsBatch(projectShots.map((s) => s.id));
  const shotsWithVideo = projectShots
    .map((s) => ({
      shot: s,
      videoUrl: legacy.get(s.id)?.videoUrl ?? legacy.get(s.id)?.referenceVideoUrl ?? null,
    }))
    .filter((x): x is { shot: typeof projectShots[number]; videoUrl: string } => !!x.videoUrl);

  const completedShots = shotsWithVideo.map((x) => x.shot);
  const videoPaths = shotsWithVideo.map((x) => x.videoUrl);

  if (videoPaths.length === 0) {
    throw new Error("No video clips to assemble");
  }

  // Build transitions array from shot transitionOut / transitionIn fields
  const transitions: TransitionType[] = completedShots.slice(0, -1).map((shot, i) => {
    const nextShot = completedShots[i + 1];
    // Prefer current shot's transitionOut, fall back to next shot's transitionIn
    return ((shot.transitionOut && shot.transitionOut !== "cut")
      ? shot.transitionOut
      : (nextShot?.transitionIn || "cut")) as TransitionType;
  });

  // Get dialogues for subtitles
  const subtitles: {
    text: string;
    shotSequence: number;
    dialogueSequence: number;
    dialogueCount: number;
    startRatio?: number;
    endRatio?: number;
  }[] = [];

  for (const shot of completedShots) {
    const shotDialogues = await db
      .select({
        text: dialogues.text,
        characterName: characters.name,
        sequence: dialogues.sequence,
        shotSequence: shots.sequence,
        startRatio: dialogues.startRatio,
        endRatio: dialogues.endRatio,
      })
      .from(dialogues)
      .innerJoin(characters, eq(dialogues.characterId, characters.id))
      .innerJoin(shots, eq(dialogues.shotId, shots.id))
      .where(eq(dialogues.shotId, shot.id))
      .orderBy(asc(dialogues.sequence));

    const count = shotDialogues.length;
    shotDialogues.forEach((d, idx) => {
      const sr = d.startRatio ? parseFloat(String(d.startRatio)) : undefined;
      const er = d.endRatio ? parseFloat(String(d.endRatio)) : undefined;
      subtitles.push({
        text: `${d.characterName}: ${d.text}`,
        shotSequence: d.shotSequence,
        dialogueSequence: idx,
        dialogueCount: count,
        startRatio: sr,
        endRatio: er,
      });
    });
  }

  // Load project for title card and BGM
  const [project] = await db
    .select({ title: projects.title, bgmUrl: projects.bgmUrl })
    .from(projects)
    .where(eq(projects.id, payload.projectId));

  // Resolve BGM path: episode-level overrides project-level
  let bgmPath: string | undefined;
  if (project?.bgmUrl) {
    bgmPath = project.bgmUrl;
  }
  // Check if shots belong to an episode and if it has its own BGM
  const episodeId = completedShots[0]?.episodeId;
  if (episodeId) {
    const [ep] = await db
      .select({ bgmUrl: episodes.bgmUrl })
      .from(episodes)
      .where(eq(episodes.id, episodeId));
    if (ep?.bgmUrl) bgmPath = ep.bgmUrl;
  }

  // Title and credits cards
  const titleCard = project?.title
    ? { text: project.title, duration: 3 }
    : undefined;
  const creditsCard = { text: "Made with AIComicBuilder", duration: 2 };

  const result = process.env.AICOMIC_MOCK_MODE === "1"
    ? createMockAssembledVideo(payload.projectId, videoPaths, subtitles)
    : await assembleVideo({
      videoPaths,
      subtitles,
      projectId: payload.projectId,
      shotDurations: completedShots.map((s) => s.duration ?? 10),
      transitions,
      bgmPath,
      titleCard,
      creditsCard,
    });

  await db
    .update(projects)
    .set({ status: "completed", updatedAt: new Date() })
    .where(eq(projects.id, payload.projectId));

  if (task.episodeId) {
    await db
      .update(episodes)
      .set({ status: "completed", finalVideoUrl: result.videoPath, updatedAt: new Date() })
      .where(eq(episodes.id, task.episodeId));
  }

  return { outputPath: result.videoPath, srtPath: result.srtPath };
}

function createMockAssembledVideo(
  projectId: string,
  videoPaths: string[],
  subtitles: Array<{ text: string }>,
): { videoPath: string; srtPath?: string } {
  const outputDir = path.resolve(process.env.UPLOAD_DIR || "./uploads", "mock", "final");
  fs.mkdirSync(outputDir, { recursive: true });
  const outputPath = path.join(outputDir, `${projectId}-final-${genId()}.mp4`);
  fs.writeFileSync(
    outputPath,
    [
      "MOCK_FINAL_VIDEO_PLACEHOLDER",
      `projectId=${projectId}`,
      `clips=${videoPaths.length}`,
      `subtitles=${subtitles.length}`,
      ...videoPaths.map((videoPath, index) => `clip${index + 1}=${videoPath}`),
    ].join("\n"),
  );

  return { videoPath: path.relative(process.cwd(), outputPath) };
}
