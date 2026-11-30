import { describe, expect, it } from "vitest";
import { checkVideoQuality } from "./video-quality-check";

describe("checkVideoQuality", () => {
  it("fails closed when the checker returns non-JSON text", async () => {
    const result = await checkVideoQuality(
      { generateText: async () => "looks fine" },
      "mock-video.mp4",
      undefined,
      { frameExtractor: async () => "frame.png" },
    );

    expect(result.pass).toBe(false);
    expect(result.score).toBe(0);
    expect(result.issues).toContain("Quality checker did not return JSON");
  });

  it("fails closed when frame extraction or vision QA throws", async () => {
    const result = await checkVideoQuality(
      { generateText: async () => JSON.stringify({ pass: true, score: 100, issues: [] }) },
      "missing.mp4",
      undefined,
      { frameExtractor: async () => { throw new Error("ffmpeg unavailable"); } },
    );

    expect(result.pass).toBe(false);
    expect(result.score).toBe(0);
    expect(result.issues[0]).toContain("ffmpeg unavailable");
  });

  it("normalizes valid JSON results", async () => {
    const result = await checkVideoQuality(
      { generateText: async () => "```json\n{\"score\":72,\"issues\":[],\"pass\":true}\n```" },
      "mock-video.mp4",
      undefined,
      { frameExtractor: async () => "frame.png" },
    );

    expect(result.pass).toBe(true);
    expect(result.score).toBe(72);
    expect(result.framePath).toBe("frame.png");
  });
});
