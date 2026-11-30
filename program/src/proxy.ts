import createMiddleware from "next-intl/middleware";
import { NextRequest } from "next/server";
import { routing } from "./i18n/routing";

const USER_ID_COOKIE = "aicb_uid";
const LEGACY_USER_ID_COOKIE = "ai_comic_uid";

const intlMiddleware = createMiddleware(routing);

export default function proxy(request: NextRequest) {
  const response = intlMiddleware(request);

  // Ensure the user id cookie exists before any page renders.
  // If missing, set a random UUID so server components can query by userId
  // on the very first request. The client-side FingerprintProvider will
  // later overwrite this with the real browser fingerprint if needed.
  const existingUid =
    request.cookies.get(USER_ID_COOKIE)?.value ??
    request.cookies.get(LEGACY_USER_ID_COOKIE)?.value;

  if (!existingUid) {
    const uid = crypto.randomUUID().replace(/-/g, "");
    response.cookies.set(USER_ID_COOKIE, uid, {
      maxAge: 365 * 24 * 60 * 60,
      path: "/",
      sameSite: "lax",
    });
  } else if (!request.cookies.get(USER_ID_COOKIE)) {
    response.cookies.set(USER_ID_COOKIE, existingUid, {
      maxAge: 365 * 24 * 60 * 60,
      path: "/",
      sameSite: "lax",
    });
  }

  return response;
}

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
