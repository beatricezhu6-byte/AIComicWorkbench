import { NextResponse } from "next/server";
import { assertProjectOwnership } from "@/lib/assert-project-ownership";
import { autofixStoryboard } from "@/lib/production-bible/storyboard-autofix";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: projectId } = await params;
  if (!(await assertProjectOwnership(request, projectId))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = await request.json().catch(() => ({})) as { episodeId?: string };
  const result = await autofixStoryboard(projectId, body.episodeId);
  return NextResponse.json(result);
}
