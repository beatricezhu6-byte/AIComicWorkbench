import { describe, expect, it, vi } from "vitest";
import {
  ACCOUNT_ROLE_COOKIE,
  getRoleFromCookieHeader,
  readCookieValue,
  verifyAdminPassword,
} from "./role";

describe("account role helpers", () => {
  it("defaults to user when no role cookie exists", () => {
    expect(getRoleFromCookieHeader(null)).toBe("user");
    expect(getRoleFromCookieHeader("theme=dark")).toBe("user");
  });

  it("reads admin role from cookie", () => {
    expect(getRoleFromCookieHeader(`${ACCOUNT_ROLE_COOKIE}=admin; theme=dark`)).toBe("admin");
  });

  it("parses encoded cookie values", () => {
    expect(readCookieValue("next=%2Fzh%2Fadmin", "next")).toBe("/zh/admin");
  });

  it("checks the configured admin password", () => {
    vi.stubEnv("AICB_ADMIN_PASSWORD", "secret");
    expect(verifyAdminPassword("secret")).toBe(true);
    expect(verifyAdminPassword("admin123")).toBe(false);
    vi.unstubAllEnvs();
  });
});
