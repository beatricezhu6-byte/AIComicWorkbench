import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type {
  AIProvider,
  AudioOptions,
  TextOptions,
  TTSProvider,
  VideoGenerateParams,
  VideoGenerateResult,
  VideoProvider,
} from "../types";
import { id as genId } from "@/lib/id";

const execFileAsync = promisify(execFile);

const ONE_PIXEL_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=",
  "base64",
);

function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

function resolveFfmpegPath(): string {
  return process.env.FFMPEG_PATH || "ffmpeg";
}

function sanitizeDrawText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/:/g, "\\:")
    .replace(/'/g, "\\'")
    .replace(/\r?\n/g, " ")
    .slice(0, 120);
}

export class MockTextProvider implements AIProvider {
  constructor(private readonly uploadDir = process.env.UPLOAD_DIR || "./uploads") {}

  async generateText(prompt: string, options?: TextOptions): Promise<string> {
    if (options?.images?.length) {
      return JSON.stringify({
        pass: true,
        score: 95,
        issues: [],
        mode: "mock-vision",
      });
    }

    const lowerPrompt = prompt.toLowerCase();
    if (
      (lowerPrompt.includes("character") && lowerPrompt.includes("extract")) ||
      (prompt.includes("角色") && (prompt.includes("提取") || prompt.includes("抽取")))
    ) {
      return JSON.stringify({
        characters: [
          {
            name: "Mock Hero",
            description: "A consistent commercial test protagonist with a red jacket and black hair.",
            visualHint: "red jacket",
            heightCm: 175,
            bodyType: "average",
            performanceStyle: "grounded cinematic acting",
          },
        ],
        relationships: [],
      });
    }

    if (lowerPrompt.includes("episode") || prompt.includes("分集") || prompt.includes("拆分")) {
      return JSON.stringify([
        {
          title: "Mock Episode 1",
          description: "A zero-cost validation episode generated from the imported script.",
          keywords: "mock,validation,offline",
          idea: "Mock Hero enters a room and proves the production workflow can run without paid APIs.",
          characters: ["Mock Hero"],
        },
      ]);
    }

    if (
      lowerPrompt.includes("shot") ||
      lowerPrompt.includes("storyboard") ||
      prompt.includes("分镜") ||
      prompt.includes("镜头") ||
      prompt.includes("场景")
    ) {
      return JSON.stringify([
        {
          sceneTitle: "Mock Opening",
          sceneDescription: "Mock Hero enters a neon-lit room and finds the story clue.",
          lighting: "soft neon",
          colorPalette: "red, teal, charcoal",
          shots: [
            {
              sequence: 1,
              prompt: "Mock Hero stands at the doorway, tense and alert.",
              motionScript: "The camera slowly pushes in as Mock Hero raises a hand.",
              videoScript: "Mock Hero enters the room and notices a glowing clue.",
              cameraDirection: "push-in",
              duration: 5,
              transitionIn: "cut",
              transitionOut: "cut",
              compositionGuide: "medium shot",
              focalPoint: "Mock Hero",
              depthOfField: "medium",
              soundDesign: "low room tone",
              musicCue: "quiet suspense pulse",
              dialogues: [{ character: "Mock Hero", text: "We are ready." }],
            },
          ],
        },
      ]);
    }

    if (lowerPrompt.includes("screenplay") || lowerPrompt.includes("script")) {
      return JSON.stringify({
        title: "Mock Episode",
        synopsis: "A zero-cost validation episode for the production pipeline.",
        scenes: [
          {
            title: "Mock Opening",
            description: "Mock Hero enters a neon-lit room.",
            dialogues: [{ character: "Mock Hero", text: "We are ready." }],
          },
        ],
      });
    }

    return JSON.stringify({
      provider: "mock-text",
      promptPreview: prompt.slice(0, 160),
      items: [],
    });
  }

  async generateImage(prompt: string): Promise<string> {
    const dir = path.join(this.uploadDir, "mock", "frames");
    ensureDir(dir);
    const filePath = path.join(dir, `${genId()}.png`);
    fs.writeFileSync(filePath, ONE_PIXEL_PNG);

    fs.writeFileSync(
      filePath.replace(/\.png$/, ".json"),
      JSON.stringify({ provider: "mock-image", prompt }, null, 2),
    );

    return filePath;
  }
}

export class MockImageProvider extends MockTextProvider {}

export class MockVideoProvider implements VideoProvider {
  constructor(private readonly uploadDir = process.env.UPLOAD_DIR || "./uploads") {}

  async generateVideo(params: VideoGenerateParams): Promise<VideoGenerateResult> {
    const dir = path.join(this.uploadDir, "mock", "videos");
    ensureDir(dir);
    const filePath = path.join(dir, `${genId()}.mp4`);
    const duration = Math.max(1, Math.min(params.duration || 5, 30));
    const ffmpegPath = resolveFfmpegPath();

    try {
      await execFileAsync(ffmpegPath, [
        "-y",
        "-f",
        "lavfi",
        "-i",
        `color=c=0x20242b:s=1280x720:d=${duration}`,
        "-vf",
        `drawtext=text='${sanitizeDrawText(`MOCK VIDEO ${duration}s`)}':fontcolor=white:fontsize=42:x=(w-text_w)/2:y=(h-text_h)/2`,
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        filePath,
      ]);
    } catch (err) {
      fs.writeFileSync(
        filePath,
        `MOCK_MP4_PLACEHOLDER\nreason=${err instanceof Error ? err.message : String(err)}\n`,
      );
    }

    fs.writeFileSync(
      filePath.replace(/\.mp4$/, ".json"),
      JSON.stringify({ provider: "mock-video", params }, null, 2),
    );

    return { filePath };
  }
}

export class MockTTSProvider implements TTSProvider {
  constructor(private readonly uploadDir = process.env.UPLOAD_DIR || "./uploads") {}

  async generateSpeech(text: string, options?: AudioOptions): Promise<string> {
    const dir = path.join(this.uploadDir, "mock", "audio");
    ensureDir(dir);
    const filePath = path.join(dir, `${genId()}.${options?.format || "wav"}`);
    const duration = Math.max(1, Math.min(options?.durationSeconds || 2, 30));
    const ffmpegPath = resolveFfmpegPath();

    try {
      await execFileAsync(ffmpegPath, [
        "-y",
        "-f",
        "lavfi",
        "-i",
        "anullsrc=channel_layout=stereo:sample_rate=44100",
        "-t",
        String(duration),
        filePath,
      ]);
    } catch (err) {
      fs.writeFileSync(
        filePath,
        `MOCK_AUDIO_PLACEHOLDER\nreason=${err instanceof Error ? err.message : String(err)}\n`,
      );
    }

    fs.writeFileSync(
      filePath.replace(/\.(wav|mp3)$/, ".json"),
      JSON.stringify({ provider: "mock-tts", text, options }, null, 2),
    );

    return filePath;
  }
}
