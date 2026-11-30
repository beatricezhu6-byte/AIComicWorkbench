import type { TextOptions } from "@/lib/ai/types";
import ffmpeg from "fluent-ffmpeg";
import fs from "node:fs";
import path from "node:path";
import { id as genId } from "@/lib/id";

interface QualityResult {
  pass: boolean;
  score: number;
  issues: string[];
  framePath?: string;
}

interface VideoQualityOptions {
  frameExtractor?: (videoPath: string) => Promise<string>;
}

const QUALITY_CHECK_PROMPT = `Analyze the extracted video frame for visual quality problems. Score 0-100.
Check:
1. Face integrity: no deformation, correct proportions, natural features.
2. Body integrity: correct hands/fingers, natural pose, no extra limbs.
3. Visual consistency: no severe artifacts, glitches, object melting, or impossible blending.
4. Image quality: clear, coherent lighting, no severe color banding.
5. If a reference frame is provided, check character consistency against the reference.

Return valid JSON only, without markdown:
{"score": <number 0-100>, "issues": ["<issue>", ...], "pass": <boolean>}

Scores >= 60 pass unless there are severe visual defects.`;

const MOCK_QA_FRAME = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=",
  "base64",
);

export async function extractVideoQaFrame(videoPath: string): Promise<string> {
  const resolvedVideoPath = path.resolve(videoPath);
  if (!fs.existsSync(resolvedVideoPath)) {
    throw new Error(`Video file not found: ${videoPath}`);
  }

  const outputDir = path.resolve(process.env.UPLOAD_DIR || "./uploads", "qa-frames");
  fs.mkdirSync(outputDir, { recursive: true });
  const framePath = path.join(outputDir, `${genId()}.png`);

  if (process.env.AICOMIC_MOCK_MODE === "1") {
    const header = fs.readFileSync(resolvedVideoPath, "utf8").slice(0, 32);
    if (header.startsWith("MOCK_MP4_PLACEHOLDER")) {
      fs.writeFileSync(framePath, MOCK_QA_FRAME);
      return framePath;
    }
  }

  await new Promise<void>((resolve, reject) => {
    ffmpeg(resolvedVideoPath)
      .outputOptions(["-frames:v", "1", "-q:v", "2"])
      .output(framePath)
      .on("end", () => resolve())
      .on("error", (err) => reject(new Error(`Video QA frame extraction failed: ${err.message}`)))
      .run();
  });

  return framePath;
}

function normalizeQualityResult(parsed: Record<string, unknown>, framePath: string): QualityResult {
  const score = typeof parsed.score === "number" && Number.isFinite(parsed.score)
    ? Math.max(0, Math.min(100, parsed.score))
    : 0;
  const issues = Array.isArray(parsed.issues)
    ? parsed.issues.map(String)
    : ["Quality checker did not return an issues array"];

  return {
    pass: typeof parsed.pass === "boolean" ? parsed.pass : score >= 60,
    score,
    issues,
    framePath,
  };
}

export async function checkVideoQuality(
  provider: { generateText: (prompt: string, options?: TextOptions) => Promise<string> },
  videoPath: string,
  referenceFrameUrl?: string,
  options?: VideoQualityOptions,
): Promise<QualityResult> {
  try {
    const framePath = await (options?.frameExtractor ?? extractVideoQaFrame)(videoPath);
    const images = [framePath];
    if (referenceFrameUrl) images.push(referenceFrameUrl);

    const result = await provider.generateText(QUALITY_CHECK_PROMPT, {
      images,
    });

    const jsonMatch = result.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return {
        pass: false,
        score: 0,
        issues: ["Quality checker did not return JSON"],
        framePath,
      };
    }

    const parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
    return normalizeQualityResult(parsed, framePath);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      pass: false,
      score: 0,
      issues: [`Quality check failed: ${message}`],
    };
  }
}
