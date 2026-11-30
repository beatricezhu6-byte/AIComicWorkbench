"use client";

import { FormEvent, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import { LockKeyhole, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AdminLoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const locale = useLocale();
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nextPath = searchParams.get("next") || `/${locale}/admin/control`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "admin", password }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error || "管理员登录失败");
      router.push(nextPath);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[--surface] p-4 lg:p-8">
      <div className="mx-auto max-w-xl">
        <section className="rounded-lg border border-[--border-subtle] bg-white p-6">
          <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[--text-primary]">管理员入口</h1>
          <p className="mt-3 text-sm leading-6 text-[--text-secondary]">
            这里用于管理 API 配置、订单收款、积分账户和真实成本。客户入口不会展示这些内容。
          </p>

          <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <label className="text-xs font-medium text-[--text-muted]" htmlFor="admin-password">管理员密码</label>
              <input
                id="admin-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-2 h-10 w-full rounded-lg border border-[--border-subtle] bg-white px-3 text-sm outline-none focus:border-primary"
                placeholder="输入管理员密码"
                autoComplete="current-password"
              />
            </div>
            <Button className="w-full" type="submit" disabled={loading || password.length < 4}>
              <LockKeyhole className="h-4 w-4" />
              {loading ? "正在进入后台..." : "进入管理员端"}
            </Button>
          </form>

          {error && <div className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}
        </section>
      </div>
    </main>
  );
}
