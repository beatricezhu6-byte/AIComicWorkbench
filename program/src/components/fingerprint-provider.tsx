"use client";

import { useEffect } from "react";

const STORAGE_KEY = "ai_comic_uid";
const USER_ID_COOKIE = "aicb_uid";
const LEGACY_USER_ID_COOKIE = "ai_comic_uid";
const SESSION_SYNC_EVENT = "aicb-session-sync";

/**
 * Syncs the user id cookie (set by middleware on first request)
 * into localStorage so that apiFetch can read it via getUserId().
 */
export function FingerprintProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  useEffect(() => {
    const syncFromCookie = () => {
      const cookies = document.cookie.split("; ");
      const cookieUid =
        cookies.find((c) => c.startsWith(`${USER_ID_COOKIE}=`))?.split("=")[1] ??
        cookies.find((c) => c.startsWith(`${LEGACY_USER_ID_COOKIE}=`))?.split("=")[1];

      if (cookieUid) {
        localStorage.setItem(STORAGE_KEY, cookieUid);
      }
    };

    syncFromCookie();
    window.addEventListener(SESSION_SYNC_EVENT, syncFromCookie);
    return () => window.removeEventListener(SESSION_SYNC_EVENT, syncFromCookie);
  }, []);

  return <>{children}</>;
}
