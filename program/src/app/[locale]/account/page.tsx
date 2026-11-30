"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import {
  ArrowRight,
  Coins,
  FileText,
  Loader2,
  ReceiptText,
  Save,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-fetch";
import { formatCredits } from "@/lib/billing/credits";

type PublicUser = {
  id: string;
  name: string;
  phone: string;
  email: string;
  createdAt: string;
  status: "active" | "disabled";
};

type Session = { user: PublicUser | null };
type Billing = { account: { balanceCredits: number; lifetimeSpentCredits: number; lifetimePurchasedCredits: number } };

export default function PersonalCenterPage() {
  const locale = useLocale();
  const [session, setSession] = useState<Session | null>(null);
  const [billing, setBilling] = useState<Billing | null>(null);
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

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [userResponse, billingResponse] = await Promise.all([
        apiFetch("/api/auth/profile"),
        apiFetch("/api/billing/account"),
      ]);
      const nextSession = (await userResponse.json()) as Session;
      const nextBilling = (await billingResponse.json()) as Billing;
      setSession(nextSession);
      setBilling(nextBilling);
      setName(nextSession.user?.name ?? "");
      setPhone(nextSession.user?.phone ?? "");
      setEmail(nextSession.user?.email ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
  }, [load]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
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
      const payload = (await response.json()) as Session;
      setSession(payload);
      setName(payload.user?.name ?? "");
      setPhone(payload.user?.phone ?? "");
      setEmail(payload.user?.email ?? "");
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

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }

  const user = session?.user;
  const initial = user?.name?.slice(0, 1).toUpperCase() || "客";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section className="rounded-lg border border-[--border-subtle] bg-white p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-xl font-bold text-primary">{initial}</div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">用户服务</p>
              <h1 className="mt-2 font-display text-2xl font-bold text-[--text-primary]">个人中心</h1>
              <p className="mt-1 text-sm text-[--text-secondary]">{user?.name || "漫剧创作者"}，在这里管理资料、密码和积分。</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/${locale}/account/credits`}>
              <Button variant="outline"><ReceiptText className="h-4 w-4" />积分明细</Button>
            </Link>
            <Link href={`/${locale}/account/recharge`}>
              <Button><Coins className="h-4 w-4" />充值积分</Button>
            </Link>
          </div>
        </div>
      </section>

      {error && <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}
      {saved && <div className="rounded-lg border border-[--success]/30 bg-[--success]/5 p-4 text-sm text-[--success]">账号信息已保存。</div>}

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-[--border-subtle] bg-white p-5">
          <Coins className="h-5 w-5 text-primary" />
          <p className="mt-4 text-xs text-[--text-muted]">可用积分</p>
          <p className="mt-1 text-2xl font-bold">{formatCredits(billing?.account.balanceCredits ?? 0)}</p>
        </div>
        <div className="rounded-lg border border-[--border-subtle] bg-white p-5">
          <FileText className="h-5 w-5 text-blue-600" />
          <p className="mt-4 text-xs text-[--text-muted]">累计制作消耗</p>
          <p className="mt-1 text-2xl font-bold">{formatCredits(billing?.account.lifetimeSpentCredits ?? 0)}</p>
        </div>
        <div className="rounded-lg border border-[--border-subtle] bg-white p-5">
          <ShieldCheck className="h-5 w-5 text-emerald-600" />
          <p className="mt-4 text-xs text-[--text-muted]">账户状态</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600">{user?.status === "disabled" ? "已停用" : "正常"}</p>
        </div>
      </section>

      <form onSubmit={saveProfile} className="grid gap-5 lg:grid-cols-[1fr_0.9fr]">
        <section className="rounded-lg border border-[--border-subtle] bg-white p-5">
          <div className="flex items-center gap-2">
            <UserRound className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold">基础资料</h2>
          </div>
          <div className="mt-5 grid gap-4">
            <label className="grid gap-1 text-sm">
              <span className="text-xs text-[--text-muted]">显示名称</span>
              <input value={name} onChange={(event) => setName(event.target.value)} className="h-10 rounded-lg border border-[--border-subtle] px-3 text-sm outline-none focus:border-primary" />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="text-xs text-[--text-muted]">手机号 / 登录账号</span>
              <input value={phone} onChange={(event) => setPhone(event.target.value)} className="h-10 rounded-lg border border-[--border-subtle] px-3 text-sm outline-none focus:border-primary" />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="text-xs text-[--text-muted]">邮箱</span>
              <input value={email} onChange={(event) => setEmail(event.target.value)} className="h-10 rounded-lg border border-[--border-subtle] px-3 text-sm outline-none focus:border-primary" />
            </label>
            <p className="text-xs text-[--text-muted]">加入时间：{user?.createdAt ? new Date(user.createdAt).toLocaleDateString("zh-CN") : "--"}</p>
          </div>
        </section>

        <section className="rounded-lg border border-[--border-subtle] bg-white p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold">修改密码</h2>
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

        <div className="flex flex-col gap-3 lg:col-span-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid gap-3 sm:grid-cols-2 lg:min-w-[520px]">
            <Link href={`/${locale}/projects`} className="flex items-center justify-between rounded-lg border border-[--border-subtle] bg-white p-4 hover:border-primary">
              <span className="flex items-center gap-3 text-sm font-medium"><FileText className="h-5 w-5 text-primary" />我的项目</span>
              <ArrowRight className="h-4 w-4 text-[--text-muted]" />
            </Link>
            <Link href={`/${locale}/account/credits`} className="flex items-center justify-between rounded-lg border border-[--border-subtle] bg-white p-4 hover:border-primary">
              <span className="flex items-center gap-3 text-sm font-medium"><ReceiptText className="h-5 w-5 text-primary" />积分流水</span>
              <ArrowRight className="h-4 w-4 text-[--text-muted]" />
            </Link>
          </div>
          <Button disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            保存账号设置
          </Button>
        </div>
      </form>
    </div>
  );
}
