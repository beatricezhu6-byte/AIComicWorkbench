import { NextResponse } from "next/server";
import {
  ACCOUNT_ROLE_COOKIE,
  USER_ID_COOKIE,
  LEGACY_USER_ID_COOKIE,
  getRequestRole,
  readCookieValue,
  verifyAdminPassword,
  type AccountRole,
} from "@/lib/auth/role";
import { authenticateOrCreateUser, ensureLocalUser, migrateAnonymousUserData, toPublicUser, verifyPassword } from "@/lib/auth/users";

function attachSessionCookies(response: NextResponse, role: AccountRole, userId: string) {
  response.cookies.set(ACCOUNT_ROLE_COOKIE, role, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
  });
  response.cookies.set(USER_ID_COOKIE, userId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
  });
  response.cookies.set(LEGACY_USER_ID_COOKIE, userId, {
    sameSite: "lax",
    path: "/",
  });
  return response;
}

async function withRoleCookie(role: AccountRole, request: Request) {
  const currentUserId =
    readCookieValue(request.headers.get("cookie"), USER_ID_COOKIE) ??
    readCookieValue(request.headers.get("cookie"), LEGACY_USER_ID_COOKIE);
  const user = await ensureLocalUser({
    userId: role === "admin" ? "admin" : currentUserId,
    role,
  });
  return attachSessionCookies(
    NextResponse.json({ role, isAdmin: role === "admin", user: toPublicUser(user) }),
    role,
    user.id,
  );
}

export async function GET(request: Request) {
  const role = getRequestRole(request);
  const userId =
    readCookieValue(request.headers.get("cookie"), USER_ID_COOKIE) ??
    readCookieValue(request.headers.get("cookie"), LEGACY_USER_ID_COOKIE);
  const user = userId ? await ensureLocalUser({ userId, role }) : null;
  return NextResponse.json({ role, isAdmin: role === "admin", user: user ? toPublicUser(user) : null });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Partial<{
    mode: AccountRole;
    password: string;
    phone: string;
    name: string;
  }>;

  if (body.mode === "admin") {
    const admin = await ensureLocalUser({ userId: "admin", role: "admin" });
    const matchesStoredPassword = admin.passwordHash ? verifyPassword(body.password ?? "", admin.passwordHash) : false;
    if (!matchesStoredPassword && !verifyAdminPassword(body.password)) {
      return NextResponse.json({ error: "管理员密码不正确" }, { status: 401 });
    }
    return withRoleCookie("admin", request);
  }

  if (body.mode === "user" && body.phone && body.password) {
    try {
      const user = await authenticateOrCreateUser({
        phone: body.phone,
        password: body.password,
        name: body.name,
      });
      const anonymousUserId =
        readCookieValue(request.headers.get("cookie"), USER_ID_COOKIE) ??
        readCookieValue(request.headers.get("cookie"), LEGACY_USER_ID_COOKIE) ??
        request.headers.get("x-user-id");
      await migrateAnonymousUserData({ fromUserId: anonymousUserId, toUserId: user.id });
      return attachSessionCookies(
        NextResponse.json({ role: "user", isAdmin: false, user: toPublicUser(user) }),
        "user",
        user.id,
      );
    } catch (err) {
      return NextResponse.json({ error: err instanceof Error ? err.message : "登录失败" }, { status: 401 });
    }
  }

  return withRoleCookie("user", request);
}
