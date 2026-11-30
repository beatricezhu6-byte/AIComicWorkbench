import { NextResponse } from "next/server";
import { getRequestRole, readCookieValue, USER_ID_COOKIE } from "@/lib/auth/role";
import { ensureLocalUser, toPublicUser, updateLocalUserPassword, updateLocalUserProfile } from "@/lib/auth/users";

function getSessionUser(request: Request) {
  const role = getRequestRole(request);
  const userId = readCookieValue(request.headers.get("cookie"), USER_ID_COOKIE);
  return {
    role,
    userId: role === "admin" ? "admin" : userId,
  };
}

export async function GET(request: Request) {
  const session = getSessionUser(request);
  if (!session.userId) return NextResponse.json({ error: "需要先登录" }, { status: 401 });
  const user = await ensureLocalUser({ userId: session.userId, role: session.role });
  return NextResponse.json({ role: session.role, isAdmin: session.role === "admin", user: toPublicUser(user) });
}

export async function PATCH(request: Request) {
  const session = getSessionUser(request);
  if (!session.userId) return NextResponse.json({ error: "需要先登录" }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as Partial<{
    name: string;
    phone: string;
    email: string;
    currentPassword: string;
    nextPassword: string;
  }>;

  try {
    let user = await updateLocalUserProfile({
      userId: session.userId,
      name: body.name,
      phone: body.phone,
      email: body.email,
    });

    if (body.nextPassword?.trim()) {
      user = await updateLocalUserPassword({
        userId: session.userId,
        currentPassword: body.currentPassword,
        nextPassword: body.nextPassword,
        allowWithoutCurrent: session.role === "admin" && !user.passwordHash,
      });
    }

    return NextResponse.json({ role: session.role, isAdmin: session.role === "admin", user: toPublicUser(user) });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "保存失败" }, { status: 400 });
  }
}
