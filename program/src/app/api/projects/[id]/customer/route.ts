import { NextResponse } from "next/server";
import { getUserIdFromRequest } from "@/lib/get-user-id";
import { loadCustomerProject } from "@/lib/client-workspace/customer-project";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const userId = getUserIdFromRequest(request);
  if (!userId) return NextResponse.json({ error: "Missing user" }, { status: 401 });
  const project = await loadCustomerProject(id, userId);
  if (!project) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(project);
}
