import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MockImageProvider, MockTextProvider, MockTTSProvider, MockVideoProvider } from "./mock";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aicomic-mock-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("mock providers", () => {
  it("returns deterministic offline text and vision QA JSON", async () => {
    const provider = new MockTextProvider(makeTempDir());

    const text = JSON.parse(await provider.generateText("hello world")) as { provider: string };
    expect(text.provider).toBe("mock-text");

    const vision = JSON.parse(await provider.generateText("check", { images: ["frame.png"] })) as {
      pass: boolean;
      score: number;
    };
    expect(vision.pass).toBe(true);
    expect(vision.score).toBeGreaterThan(0);
  });

  it("writes an offline placeholder image and metadata", async () => {
    const uploadDir = makeTempDir();
    const provider = new MockImageProvider(uploadDir);
    const imagePath = await provider.generateImage("dragon hero first frame");

    expect(fs.existsSync(imagePath)).toBe(true);
    expect(path.extname(imagePath)).toBe(".png");
    expect(fs.existsSync(imagePath.replace(/\.png$/, ".json"))).toBe(true);
  });

  it("exposes video and tts mock provider classes for pipeline wiring", () => {
    expect(new MockVideoProvider(makeTempDir())).toBeInstanceOf(MockVideoProvider);
    expect(new MockTTSProvider(makeTempDir())).toBeInstanceOf(MockTTSProvider);
  });
});
