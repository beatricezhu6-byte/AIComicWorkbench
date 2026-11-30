"use client";

import { FormEvent, useEffect, useState } from "react";
import { Loader2, Save, ShieldCheck, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-fetch";

type PublicUser = {
  id: string;
  name: string;
  phone: string;
  email: string;
  role: "user" | "admin";
  status: "active" | "disabled";
};

export default function AdminAccountPage() {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch("/api/auth/profile")
      .then(async (response) => {
        const payload = (await response.json()) as { user: PublicUser };
        setUser(payload.user);
        setName(payload.user.name ?? "");
        setPhone(payload.user.phone ?? "");
        setEmail(payload.user.email ?? "");
      })
      .catch((err) => setError(err instanceof Error ? err.message : String(err)))
      .finally(() => setLoading(false));
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    if (nextPassword && nextPassword !== confirmPassword) {
      setError("两次输入的新密码不一致");
      return;
    }
    setSaving(true);
    try {
      const response = await apiFetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          email,
          currentPassword,
          nextPassword,
        }),
      });
      const payload = (await response.json()) as { user: PublicUser };
      setUser(payload.user);
      setName(payload.user.name ?? "");
      setPhone(payload.user.phone ?? "");
      setEmail(payload.user.email ?? "");
      setCurrentPassword("");
      setNextPassword("");
      setConfirmPassword("");
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="p-4 lg:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <section className="rounded-lg border border-[--border-subtle] bg-white p-5">
          <div className="mb-2 flex items-center gap-2">
            <UserRound className="h-5 w-5 text-blue-600" />
            <Badge variant="outline">管理员端</Badge>
          </div>
          <h1 className="font-display text-2xl font-bold text-[--text-primary]">账号设置</h1>
          <p className="mt-1 text-sm text-[--text-secondary]">修改管理员名称、联系方式和登录密码。</p>
        </section>

        {loading ? (
          <div className="flex min-h-64 items-center justify-center rounded-lg border border-[--border-subtle] bg-white">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : (
          <form onSubmit={save} className="grid gap-5 lg:grid-cols-[1fr_0.85fr]">
            <section className="rounded-lg border border-[--border-subtle] bg-white p-5">
              <div className="flex items-center gap-2">
                <UserRound className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold">基础资料</h2>
              </div>
              <div className="mt-5 grid gap-4">
                <label className="grid gap-1 text-sm">
                  <span className="text-xs text-[--text-muted]">账号 ID</span>
                  <input value={user?.id ?? ""} disabled className="h-10 rounded-lg border border-[--border-subtle] bg-[--surface] px-3 text-sm text-[--text-muted]" />
                </label>
                <label className="grid gap-1 text-sm">
                  <span className="text-xs text-[--text-muted]">显示名称</span>
                  <input value={name} onChange={(event) => setName(event.target.value)} className="h-10 rounded-lg border border-[--border-subtle] px-3 text-sm outline-none focus:border-primary" />
                </label>
                <label className="grid gap-1 text-sm">
                  <span className="text-xs text-[--text-muted]">手机号</span>
                  <input value={phone} onChange={(event) => setPhone(event.target.value)} className="h-10 rounded-lg border border-[--border-subtle] px-3 text-sm outline-none focus:border-primary" />
                </label>
                <label className="grid gap-1 text-sm">
                  <span className="text-xs text-[--text-muted]">邮箱</span>
                  <input value={email} onChange={(event) => setEmail(event.target.value)} className="h-10 rounded-lg border border-[--border-subtle] px-3 text-sm outline-none focus:border-primary" />
                </label>
              </div>
            </section>

            <section className="rounded-lg border border-[--border-subtle] bg-white p-5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold">安全设置</h2>
              </div>
              <div className="mt-5 grid gap-4">
                <label className="grid gap-1 text-sm">
                  <span className="text-xs text-[--text-muted]">当前密码</span>
                  <input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className="h-10 rounded-lg border border-[--border-subtle] px-3 text-sm outline-none focus:border-primary" />
                </label>
                <label className="grid gap-1 text-sm">
                  <span className="text-xs text-[--text-muted]">新密码</span>
                  <input type="password" value={nextPassword} onChange={(event) => setNextPassword(event.target.value)} className="h-10 rounded-lg border border-[--border-subtle] px-3 text-sm outline-none focus:border-primary" placeholder="至少 6 位" />
                </label>
                <label className="grid gap-1 text-sm">
                  <span className="text-xs text-[--text-muted]">确认新密码</span>
                  <input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="h-10 rounded-lg border border-[--border-subtle] px-3 text-sm outline-none focus:border-primary" />
                </label>
              </div>
            </section>

            <div className="lg:col-span-2">
              {error && <div className="mb-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}
              {saved && <div className="mb-3 rounded-lg border border-[--success]/30 bg-[--success]/5 p-4 text-sm text-[--success]">账号设置已保存。</div>}
              <Button disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                保存账号设置
              </Button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
