import { NextResponse } from "next/server";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { loadProjectScenePropBible } from "@/lib/production-bible/scene-prop-bible";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: projectId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const bible = await loadProjectScenePropBible(projectId);
  return NextResponse.json(bible);
}
