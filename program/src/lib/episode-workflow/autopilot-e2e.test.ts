import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { afterEach, describe, expect, it, vi } from "vitest";

const tempDirs: string[] = [];
const require = createRequire(import.meta.url);

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aicomic-e2e-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  vi.resetModules();
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Windows can briefly keep native SQLite handles locked after module reset.
    }
  }
  delete process.env.DATABASE_URL;
  delete process.env.UPLOAD_DIR;
  delete process.env.AICOMIC_MOCK_MODE;
});

function canOpenNativeSqlite(): boolean {
  try {
    const Database = require("better-sqlite3") as typeof import("better-sqlite3");
    const sqlite = new Database(":memory:");
    sqlite.close();
    return true;
  } catch {
    return false;
  }
}

describe("episode autopilot mock e2e", () => {
  const dbIt = canOpenNativeSqlite() ? it : it.skip;

  dbIt("runs a zero-cost episode from script to mock final video", async () => {
    const root = makeTempDir();
    process.env.DATABASE_URL = `file:${path.join(root, "aicomic.db")}`;
    process.env.UPLOAD_DIR = path.join(root, "uploads");
    process.env.AICOMIC_MOCK_MODE = "1";

    const [{ runMigrations, db }, schema, { registerPipelineHandlers }, { runEpisodeAutopilot }, queue, worker] = await Promise.all([
      import("@/lib/db"),
      import("@/lib/db/schema"),
      import("@/lib/pipeline"),
      import("./autopilot"),
      import("@/lib/task-queue/queue"),
      import("@/lib/task-queue/worker"),
    ]);

    runMigrations();
    registerPipelineHandlers();

    await db.insert(schema.projects).values({
      id: "project_mock_e2e",
      userId: "user_mock_e2e",
      title: "Commercial Mock Demo",
      idea: "A sellable zero-cost validation demo.",
      script: "Mock Hero enters a room and says: We are ready.",
    });

    await db.insert(schema.episodes).values({
      id: "episode_mock_e2e",
      projectId: "project_mock_e2e",
      title: "Episode 1",
      sequence: 1,
      script: "Mock Hero enters a room and says: We are ready.",
    });

    const firstPlan = await runEpisodeAutopilot({
      projectId: "project_mock_e2e",
      episodeId: "episode_mock_e2e",
      userId: "user_mock_e2e",
      dryRun: false,
      continueUntilBlocked: true,
    });

    expect(firstPlan.actions[0]?.type).toBe("character_extract");

    for (let i = 0; i < 20; i++) {
      const task = await queue.dequeueTask();
      if (!task) break;
      await worker.processTask(task);
    }

    const [episode] = await db
      .select()
      .from(schema.episodes)
      .where((await import("drizzle-orm")).eq(schema.episodes.id, "episode_mock_e2e"));

    expect(episode.status).toBe("completed");
    expect(episode.finalVideoUrl).toContain("mock");
    expect(fs.existsSync(path.resolve(episode.finalVideoUrl!))).toBe(true);

    const workflowState = JSON.parse(episode.workflowState || "{}") as {
      DONE?: { status?: string };
      ASSEMBLE?: { status?: string };
    };
    expect(workflowState.ASSEMBLE?.status).toBe("PASSED");
    expect(workflowState.DONE?.status).toBe("PASSED");
  });
});
