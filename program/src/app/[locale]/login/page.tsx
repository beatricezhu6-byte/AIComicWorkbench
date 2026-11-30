"use client";

import { FormEvent, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import { LogIn, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const locale = useLocale();
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState<"user" | "guest" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const nextPath = searchParams.get("next") || `/${locale}`;

  async function signIn(mode: "user" | "guest") {
    setLoading(mode);
    setError(null);
    try {
      const response = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "user",
          phone: mode === "user" ? phone : undefined,
          name: mode === "user" ? name : undefined,
          password: mode === "user" ? password : undefined,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; user?: { id: string } };
      if (!response.ok) throw new Error(data.error || "登录失败");
      if (data.user?.id) {
        localStorage.setItem("ai_comic_uid", data.user.id);
        window.dispatchEvent(new Event("aicb-session-sync"));
      }
      router.push(nextPath);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(null);
    }
  }

  function submitUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void signIn("user");
  }

  return (
    <main className="min-h-[calc(100vh-3.5rem)] bg-[--surface] p-4 lg:p-8">
      <div className="mx-auto max-w-xl">
        <section className="rounded-lg border border-[--border-subtle] bg-white p-6">
          <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <LogIn className="h-5 w-5" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[--text-primary]">AI 漫剧客户入口</h1>
          <p className="mt-3 text-sm leading-6 text-[--text-secondary]">
            登录后可以创建项目、选择套餐、提交订单、查看制作进度和下载成片。
          </p>

          <form onSubmit={submitUser} className="mt-6 space-y-4">
            <div>
              <label className="text-xs font-medium text-[--text-muted]" htmlFor="customer-phone">手机号或账号</label>
              <input
                id="customer-phone"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                className="mt-2 h-10 w-full rounded-lg border border-[--border-subtle] bg-white px-3 text-sm outline-none focus:border-primary"
                placeholder="例如 13800000000"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-[--text-muted]" htmlFor="customer-name">昵称</label>
              <input
                id="customer-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="mt-2 h-10 w-full rounded-lg border border-[--border-subtle] bg-white px-3 text-sm outline-none focus:border-primary"
                placeholder="第一次使用时填写，老用户可留空"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-[--text-muted]" htmlFor="customer-password">密码</label>
              <input
                id="customer-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-2 h-10 w-full rounded-lg border border-[--border-subtle] bg-white px-3 text-sm outline-none focus:border-primary"
                placeholder="至少 4 位"
              />
            </div>
            <Button className="w-full" type="submit" disabled={!!loading || !phone.trim() || password.length < 4}>
              <UserRound className="h-4 w-4" />
              {loading === "user" ? "正在进入..." : "登录 / 注册客户账号"}
            </Button>
            <Button className="w-full" type="button" variant="outline" onClick={() => signIn("guest")} disabled={!!loading}>
              {loading === "guest" ? "正在创建体验账号..." : "不用账号，先本地体验"}
            </Button>
          </form>

          {error && <div className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}
        </section>
      </div>
    </main>
  );
}
