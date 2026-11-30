export type AccountRole = "user" | "admin";

export const ACCOUNT_ROLE_COOKIE = "aicb_role";
export const USER_ID_COOKIE = "aicb_uid";
export const LEGACY_USER_ID_COOKIE = "ai_comic_uid";

const DEFAULT_ADMIN_PASSWORD = "admin123";

export function getAdminPassword(): string {
  return process.env.AICB_ADMIN_PASSWORD?.trim() || DEFAULT_ADMIN_PASSWORD;
}

export function verifyAdminPassword(password: unknown): boolean {
  return typeof password === "string" && password === getAdminPassword();
}

export function readCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const cookies = cookieHeader.split(";");
  for (const cookie of cookies) {
    const [rawKey, ...rawValue] = cookie.trim().split("=");
    if (rawKey === name) return decodeURIComponent(rawValue.join("="));
  }
  return null;
}

export function getRoleFromCookieHeader(cookieHeader: string | null): AccountRole {
  return readCookieValue(cookieHeader, ACCOUNT_ROLE_COOKIE) === "admin" ? "admin" : "user";
}

export function getRequestRole(request: Request): AccountRole {
  return getRoleFromCookieHeader(request.headers.get("cookie"));
}

export function isAdminRequest(request: Request): boolean {
  return getRequestRole(request) === "admin";
}
