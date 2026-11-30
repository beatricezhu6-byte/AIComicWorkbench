import { beforeEach, describe, expect, it, vi } from "vitest";

describe("local customer accounts", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("DATABASE_URL", `file:./data/test-users-${Date.now()}-${Math.random()}.db`);
  });

  it("creates a customer on first login and rejects a wrong password later", async () => {
    const [{ runMigrations }, { authenticateOrCreateUser }] = await Promise.all([
      import("@/lib/db"),
      import("./users"),
    ]);

    runMigrations();

    const created = await authenticateOrCreateUser({
      phone: "13800000000",
      password: "1234",
      name: "测试客户",
    });
    expect(created.phone).toBe("13800000000");
    expect(created.name).toBe("测试客户");

    const again = await authenticateOrCreateUser({
      phone: "13800000000",
      password: "1234",
    });
    expect(again.id).toBe(created.id);

    await expect(authenticateOrCreateUser({
      phone: "13800000000",
      password: "wrong",
    })).rejects.toThrow("账号或密码不正确");
  });

  it("updates profile fields and requires the new password after password change", async () => {
    const [{ runMigrations }, { authenticateOrCreateUser, updateLocalUserPassword, updateLocalUserProfile }] = await Promise.all([
      import("@/lib/db"),
      import("./users"),
    ]);

    runMigrations();

    const created = await authenticateOrCreateUser({
      phone: "13900000000",
      password: "123456",
      name: "旧名称",
    });

    const profile = await updateLocalUserProfile({
      userId: created.id,
      name: "新名称",
      email: "customer@example.com",
    });
    expect(profile.name).toBe("新名称");
    expect(profile.email).toBe("customer@example.com");

    await updateLocalUserPassword({
      userId: created.id,
      currentPassword: "123456",
      nextPassword: "abcdef",
    });

    await expect(authenticateOrCreateUser({
      phone: "13900000000",
      password: "123456",
    })).rejects.toThrow("账号或密码不正确");

    const signedIn = await authenticateOrCreateUser({
      phone: "13900000000",
      password: "abcdef",
    });
    expect(signedIn.id).toBe(created.id);
  });
});
