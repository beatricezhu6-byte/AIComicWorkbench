import { describe, expect, it } from "vitest";
import { getWorkflowStepForTask } from "./task-mapping";

describe("task workflow mapping", () => {
  it("maps generation tasks to commercial workflow stages", () => {
    expect(getWorkflowStepForTask("script_parse")).toBe("SCRIPT");
    expect(getWorkflowStepForTask("character_extract")).toBe("ASSETS");
    expect(getWorkflowStepForTask("shot_split")).toBe("STORYBOARD");
    expect(getWorkflowStepForTask("frame_generate")).toBe("FRAME");
    expect(getWorkflowStepForTask("video_generate")).toBe("VIDEO");
    expect(getWorkflowStepForTask("voice_generate")).toBe("VOICE");
    expect(getWorkflowStepForTask("video_assemble")).toBe("ASSEMBLE");
  });

  it("ignores missing task types", () => {
    expect(getWorkflowStepForTask(null)).toBeNull();
  });
});
