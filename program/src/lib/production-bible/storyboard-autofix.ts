import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { characters, dialogues, episodes, scenes, shots } from "@/lib/db/schema";
import { id as genId } from "@/lib/id";
import type { ScenePropBibleIssue } from "./scene-prop-bible";

export interface StoryboardDiagnosis {
  episodeId: string;
  episodeTitle: string;
  shotCount: number;
  totalDuration: number;
  targetShotCount: number;
  targetDuration: number;
  missingShotCount: number;
  issues: ScenePropBibleIssue[];
  nextAction: string;
}

export interface StoryboardAutofixResult {
  episodeId: string;
  episodeTitle: string;
  createdScenes: number;
  createdShots: number;
  createdDialogues: number;
  diagnosisBefore: StoryboardDiagnosis;
  diagnosisAfter: StoryboardDiagnosis;
}

const BEATS = [
  {
    title: "开场钩子",
    cameraDirection: "slow push-in",
    compositionGuide: "center_dominant",
    focalPoint: "主角表情和场景核心异常",
    soundDesign: "低频氛围声、细小环境声和悬念停顿",
  },
  {
    title: "目标推进",
    cameraDirection: "tracking shot",
    compositionGuide: "leading_lines",
    focalPoint: "主角行动方向和关键道具",
    soundDesign: "脚步、衣料摩擦和逐渐增强的节奏铺底",
  },
  {
    title: "冲突升级",
    cameraDirection: "handheld push",
    compositionGuide: "diagonal",
    focalPoint: "对抗双方的距离变化",
    soundDesign: "动作冲击声、呼吸声和紧张音乐断点",
  },
  {
    title: "情绪反转",
    cameraDirection: "slow orbit",
    compositionGuide: "frame_within_frame",
    focalPoint: "角色眼神变化和隐藏信息",
    soundDesign: "环境声短暂抽离，留下情绪留白",
  },
  {
    title: "代价显现",
    cameraDirection: "low angle push",
    compositionGuide: "golden_ratio",
    focalPoint: "角色必须付出的代价或即将失去的东西",
    soundDesign: "心跳、远处压迫声和音乐低频增强",
  },
  {
    title: "结尾悬念",
    cameraDirection: "slow zoom",
    compositionGuide: "rule_of_thirds",
    focalPoint: "未解决的威胁或新线索",
    soundDesign: "悬念音、远处回响和切黑前停顿",
  },
];

function hasText(value: string | null | undefined): boolean {
  return Boolean(value?.trim());
}

function targetShotCountForEpisode(episode: typeof episodes.$inferSelect): number {
  if (episode.targetDuration && episode.targetDuration > 0) {
    return Math.max(6, Math.min(24, Math.round(episode.targetDuration / 6)));
  }
  const scriptLength = (episode.script || episode.description || episode.idea || "").length;
  if (scriptLength > 1200) return 12;
  if (scriptLength > 600) return 9;
  return 6;
}

function targetDurationForEpisode(episode: typeof episodes.$inferSelect, targetShotCount: number): number {
  if (episode.targetDuration && episode.targetDuration > 0) return episode.targetDuration;
  return targetShotCount * 6;
}

function countHookSignals(rows: Array<typeof shots.$inferSelect>): number {
  const text = rows.map((shot) => `${shot.prompt || ""} ${shot.motionScript || ""} ${shot.videoScript || ""}`).join("\n");
  const hooks = ["反转", "悬念", "秘密", "危机", "冲突", "威胁", "发现", "爆发", "逼近", "异常"];
  return hooks.filter((hook) => text.includes(hook)).length;
}

export function diagnoseStoryboardEpisode(
  episode: typeof episodes.$inferSelect,
  shotRows: Array<typeof shots.$inferSelect>,
): StoryboardDiagnosis {
  const targetShotCount = targetShotCountForEpisode(episode);
  const totalDuration = shotRows.reduce((sum, shot) => sum + (shot.duration || 0), 0);
  const targetDuration = targetDurationForEpisode(episode, targetShotCount);
  const missingShotCount = Math.max(0, targetShotCount - shotRows.length);
  const hookSignals = countHookSignals(shotRows);
  const issues: ScenePropBibleIssue[] = [];

  if (shotRows.length === 0) {
    issues.push({ level: "BLOCKER", message: "本集还没有分镜，无法进入后续镜头生产。" });
  } else if (missingShotCount > 0) {
    issues.push({ level: "WARNING", message: `镜头偏少，建议至少补 ${missingShotCount} 个节奏镜头。` });
  }
  if (totalDuration > 0 && totalDuration < Math.round(targetDuration * 0.75)) {
    issues.push({ level: "WARNING", message: "总时长偏短，故事节奏可能像剧情梗概，不像可出售成片。" });
  }
  if (shotRows.length > 0 && hookSignals < 2) {
    issues.push({ level: "WARNING", message: "缺少冲突、反转或悬念信号，商业短剧吸引力不足。" });
  }
  if (shotRows.some((shot) => !hasText(shot.motionScript))) {
    issues.push({ level: "WARNING", message: "部分镜头缺少动作脚本，需要补成可拍动作。" });
  }

  const firstBlocker = issues.find((issue) => issue.level === "BLOCKER");
  const firstWarning = issues.find((issue) => issue.level === "WARNING");

  return {
    episodeId: episode.id,
    episodeTitle: episode.title,
    shotCount: shotRows.length,
    totalDuration,
    targetShotCount,
    targetDuration,
    missingShotCount,
    issues,
    nextAction: firstBlocker?.message || firstWarning?.message || "本集分镜节奏已具备离线生产基础。",
  };
}

function buildSceneText(episode: typeof episodes.$inferSelect): string {
  return episode.description || episode.outline || episode.idea || episode.script || "本集核心剧情场景";
}

function buildPrompt(episode: typeof episodes.$inferSelect, beatTitle: string, sceneTitle: string): string {
  const premise = buildSceneText(episode).slice(0, 140);
  return `${sceneTitle}，围绕“${episode.title}”的${beatTitle}展开。${premise} 画面必须明确人物目标、情绪变化和可见动作，保留商业短剧的强冲突节奏。`;
}

function buildMotionScript(beatTitle: string, duration: number): string {
  return `0-3秒：建立${beatTitle}的核心画面，角色从静止状态进入明确动作，观众能立刻看懂当前目标。3-${duration}秒：动作继续升级，表情、道具或空间关系出现变化，尾帧停在可形成悬念或下一镜承接的位置。`;
}

export function buildStoryboardAutofixDrafts(params: {
  episode: typeof episodes.$inferSelect;
  existingShots: Array<typeof shots.$inferSelect>;
  scene: typeof scenes.$inferSelect | null;
}): Array<Partial<typeof shots.$inferInsert> & { sceneTitle: string; dialogueText: string }> {
  const { episode, existingShots, scene } = params;
  const diagnosis = diagnoseStoryboardEpisode(episode, existingShots);
  const needCount = existingShots.length === 0
    ? Math.min(6, diagnosis.targetShotCount)
    : Math.min(5, diagnosis.missingShotCount + (countHookSignals(existingShots) < 2 ? 1 : 0));
  if (needCount <= 0) return [];

  const startSequence = existingShots.reduce((max, shot) => Math.max(max, shot.sequence), 0) + 1;
  const sceneTitle = scene?.title || `${episode.title} 核心场景`;
  const selectedBeats = BEATS.slice(0, needCount);

  return selectedBeats.map((beat, index) => ({
    projectId: episode.projectId,
    episodeId: episode.id,
    sequence: startSequence + index,
    prompt: buildPrompt(episode, beat.title, sceneTitle),
    motionScript: buildMotionScript(beat.title, 6),
    videoScript: buildPrompt(episode, beat.title, sceneTitle),
    cameraDirection: beat.cameraDirection,
    duration: 6,
    transitionIn: index === 0 ? "cut" : "match_cut",
    transitionOut: index === selectedBeats.length - 1 ? "cliffhanger_cut" : "cut",
    compositionGuide: beat.compositionGuide,
    focalPoint: beat.focalPoint,
    depthOfField: "medium",
    soundDesign: beat.soundDesign,
    musicCue: index >= selectedBeats.length - 2 ? "悬念音乐增强" : "紧张铺底",
    sceneId: scene?.id,
    status: "pending",
    sceneTitle,
    dialogueText: index === selectedBeats.length - 1
      ? "等等，真正的问题才刚开始。"
      : "不能再拖了，必须现在决定。",
  }));
}

async function ensureAutofixScene(episode: typeof episodes.$inferSelect, existingScene: typeof scenes.$inferSelect | null): Promise<typeof scenes.$inferSelect> {
  if (existingScene) return existingScene;
  const [created] = await db.insert(scenes).values({
    id: genId(),
    projectId: episode.projectId,
    episodeId: episode.id,
    title: `${episode.title} 核心场景`,
    description: buildSceneText(episode),
    lighting: "根据本集情绪保持统一光线，冲突升级时提高明暗对比。",
    colorPalette: episode.colorPalette || "主色统一，避免跨镜头色彩跳变。",
    sequence: 1,
  }).returning();
  return created;
}

async function getDialogueCharacter(projectId: string): Promise<typeof characters.$inferSelect | null> {
  const [character] = await db.select().from(characters).where(eq(characters.projectId, projectId)).limit(1);
  return character || null;
}

export async function autofixStoryboard(projectId: string, episodeId?: string): Promise<{
  repairedEpisodes: number;
  createdShots: number;
  results: StoryboardAutofixResult[];
}> {
  const episodeRows = await db.select().from(episodes).where(
    episodeId ? and(eq(episodes.projectId, projectId), eq(episodes.id, episodeId)) : eq(episodes.projectId, projectId),
  ).orderBy(asc(episodes.sequence));
  const episodeIds = episodeRows.map((episode) => episode.id);
  if (!episodeIds.length) return { repairedEpisodes: 0, createdShots: 0, results: [] };

  const [shotRows, sceneRows, dialogueCharacter] = await Promise.all([
    db.select().from(shots).where(inArray(shots.episodeId, episodeIds)).orderBy(asc(shots.sequence)),
    db.select().from(scenes).where(eq(scenes.projectId, projectId)).orderBy(asc(scenes.sequence)),
    getDialogueCharacter(projectId),
  ]);

  const results: StoryboardAutofixResult[] = [];

  for (const episode of episodeRows) {
    const existingShots = shotRows.filter((shot) => shot.episodeId === episode.id);
    const diagnosisBefore = diagnoseStoryboardEpisode(episode, existingShots);
    const existingScene = sceneRows.find((scene) => scene.episodeId === episode.id) || sceneRows[0] || null;
    const scene = await ensureAutofixScene(episode, existingScene);
    const drafts = buildStoryboardAutofixDrafts({ episode, existingShots, scene });
    if (!drafts.length) continue;

    let createdDialogues = 0;
    for (const draft of drafts) {
      const shotId = genId();
      await db.insert(shots).values({
        id: shotId,
        projectId,
        sequence: draft.sequence || 1,
        prompt: draft.prompt || "",
        motionScript: draft.motionScript || "",
        videoScript: draft.videoScript || "",
        cameraDirection: draft.cameraDirection || "slow push-in",
        duration: draft.duration || 6,
        transitionIn: draft.transitionIn || "cut",
        transitionOut: draft.transitionOut || "cut",
        episodeId: episode.id,
        sceneId: draft.sceneId || scene.id,
        compositionGuide: draft.compositionGuide || "rule_of_thirds",
        focalPoint: draft.focalPoint || "角色动作和情绪变化",
        depthOfField: draft.depthOfField || "medium",
        soundDesign: draft.soundDesign || "",
        musicCue: draft.musicCue || "",
        status: "pending",
      });
      if (dialogueCharacter) {
        await db.insert(dialogues).values({
          id: genId(),
          shotId,
          characterId: dialogueCharacter.id,
          text: draft.dialogueText,
          sequence: 0,
        });
        createdDialogues += 1;
      }
    }

    const afterShots = [
      ...existingShots,
      ...drafts.map((draft, index) => ({
        id: `draft-${index}`,
        projectId,
        sequence: draft.sequence || 1,
        prompt: draft.prompt || "",
        motionScript: draft.motionScript || "",
        cameraDirection: draft.cameraDirection || "slow push-in",
        duration: draft.duration || 6,
        videoScript: draft.videoScript || "",
        videoPrompt: null,
        transitionIn: draft.transitionIn || "cut",
        transitionOut: draft.transitionOut || "cut",
        episodeId: episode.id,
        versionId: null,
        sceneId: draft.sceneId || scene.id,
        compositionGuide: draft.compositionGuide || "",
        focalPoint: draft.focalPoint || "",
        depthOfField: draft.depthOfField || "medium",
        soundDesign: draft.soundDesign || "",
        musicCue: draft.musicCue || "",
        costumeOverrides: "",
        isStale: 0,
        status: "pending" as const,
      })),
    ];

    results.push({
      episodeId: episode.id,
      episodeTitle: episode.title,
      createdScenes: existingScene ? 0 : 1,
      createdShots: drafts.length,
      createdDialogues,
      diagnosisBefore,
      diagnosisAfter: diagnoseStoryboardEpisode(episode, afterShots),
    });
  }

  return {
    repairedEpisodes: results.length,
    createdShots: results.reduce((sum, result) => sum + result.createdShots, 0),
    results,
  };
}
