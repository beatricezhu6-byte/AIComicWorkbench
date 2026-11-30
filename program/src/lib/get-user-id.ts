import { LEGACY_USER_ID_COOKIE, readCookieValue, USER_ID_COOKIE } from "@/lib/auth/role";

export function getUserIdFromRequest(request: Request): string {
  return (
    readCookieValue(request.headers.get("cookie"), USER_ID_COOKIE) ??
    readCookieValue(request.headers.get("cookie"), LEGACY_USER_ID_COOKIE) ??
    request.headers.get("x-user-id") ??
    ""
  );
}
