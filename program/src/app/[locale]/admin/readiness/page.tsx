"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  KeyRound,
  Loader2,
  ReceiptText,
  RefreshCw,
  WalletCards,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ApiError, apiFetch } from "@/lib/api-fetch";
import type { PublicModelApiConfig } from "@/lib/admin/system-config";
import type { PaymentOrderEntry } from "@/lib/billing/orders";

type ReadinessPayload = {
  configs: PublicModelApiConfig[];
  activities: Array<{ id: string; type: string; createdAt: string }>;
  finance: {
    userCount: number;
    totalBalanceCredits: number;
    failedDebitsToday: number;
  };
  users: Array<{ id: string; role: "user" | "admin" }>;
  orders: PaymentOrderEntry[];
  modelUsageSummary: {
    actualCostCents: number;
    failedCount: number;
  };
};

type CheckItem = {
  title: string;
  detail: string;
  status: "passed" | "warning" | "failed";
  href: string;
};

const channelNames: Record<string, string> = {
  text: "文本通道",
  image: "图片通道",
  video: "视频通道",
  tts: "配音通道",
};

function statusBadge(status: CheckItem["status"]) {
  if (status === "passed") return <Badge variant="success"><CheckCircle2 className="h-3.5 w-3.5" />已就绪</Badge>;
  if (status === "warning") return <Badge variant="warning"><AlertTriangle className="h-3.5 w-3.5" />需确认</Badge>;
  return <Badge variant="destructive"><XCircle className="h-3.5 w-3.5" />待处理</Badge>;
}

export default function AdminReadinessPage() {
  const locale = useLocale();
  const [data, setData] = useState<ReadinessPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const response = await apiFetch("/api/admin/control");
      setData((await response.json()) as ReadinessPayload);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) setForbidden(true);
      else setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const checks = useMemo<CheckItem[]>(() => {
    if (!data) return [];
    const channelChecks = data.configs.map((config) => {
      const ready = config.enabled && config.hasApiKey && Boolean(config.provider) && Boolean(config.modelId);
      return {
        title: channelNames[config.channel] ?? config.channel,
        detail: ready
          ? `${config.provider} / ${config.modelId} 已保存`
          : "启用真实生产前，需要确认服务商、模型和密钥状态。",
        status: ready ? "passed" as const : "warning" as const,
        href: `/${locale}/admin/api`,
      };
    });
    const pendingOrders = data.orders.filter((order) => order.status === "pending").length;
    const hasAdmin = data.users.some((user) => user.role === "admin");
    return [
      {
        title: "管理员权限隔离",
        detail: hasAdmin ? "后台已启用管理员身份判断，用户端不会展示成本和渠道配置。" : "还没有管理员账号记录，请先确认后台登录方式。",
        status: hasAdmin ? "passed" : "failed",
        href: `/${locale}/admin/users`,
      },
      ...channelChecks,
      {
        title: "订单处理",
        detail: pendingOrders > 0 ? `还有 ${pendingOrders} 个订单需要确认到账。` : "当前没有待确认订单。",
        status: pendingOrders > 0 ? "warning" : "passed",
        href: `/${locale}/admin/users`,
      },
      {
        title: "积分账户",
        detail: data.finance.userCount > 0 ? `已记录 ${data.finance.userCount} 个账户，总余额 ${data.finance.totalBalanceCredits} 积分。` : "还没有用户账户数据。",
        status: data.finance.userCount > 0 ? "passed" : "warning",
        href: `/${locale}/admin/finance`,
      },
      {
        title: "异常扣费",
        detail: data.finance.failedDebitsToday > 0 ? `今天有 ${data.finance.failedDebitsToday} 次扣费失败。` : "今天没有扣费失败记录。",
        status: data.finance.failedDebitsToday > 0 ? "warning" : "passed",
        href: `/${locale}/admin/finance`,
      },
      {
        title: "日志审计",
        detail: data.activities.length > 0 ? `已记录 ${data.activities.length} 条后台、订单和账户动作。` : "还没有可审计的操作记录。",
        status: data.activities.length > 0 ? "passed" : "warning",
        href: `/${locale}/admin/logs`,
      },
      {
        title: "模型失败记录",
        detail: data.modelUsageSummary.failedCount > 0 ? `模型调用失败 ${data.modelUsageSummary.failedCount} 次，需要排查。` : "暂无模型失败记录。",
        status: data.modelUsageSummary.failedCount > 0 ? "warning" : "passed",
        href: `/${locale}/admin/finance`,
      },
    ];
  }, [data, locale]);

  const passed = checks.filter((item) => item.status === "passed").length;
  const warnings = checks.filter((item) => item.status === "warning").length;
  const failed = checks.filter((item) => item.status === "failed").length;

  if (forbidden) {
    return (
      <main className="p-4 lg:p-8">
        <section className="mx-auto max-w-3xl rounded-lg border border-[--warning]/30 bg-white p-6">
          <h1 className="text-xl font-bold text-[--text-primary]">需要管理员登录</h1>
          <p className="mt-2 text-sm text-[--text-secondary]">上线检查只对管理员开放。</p>
          <Link href={`/${locale}/admin/login?next=/${locale}/admin/readiness`}>
            <Button className="mt-4">进入管理员登录</Button>
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="p-4 lg:p-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-5">
        <section className="rounded-lg border border-[--border-subtle] bg-white p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="mb-2 flex items-center gap-2">
                <ClipboardCheck className="h-5 w-5 text-blue-600" />
                <Badge variant="outline">上线前检查</Badge>
              </div>
              <h1 className="font-display text-2xl font-bold text-[--text-primary]">运营待办与上线检查</h1>
              <p className="mt-1 text-sm text-[--text-secondary]">
                按后台真实数据检查账号隔离、API 渠道、订单、积分、日志和失败记录。
              </p>
            </div>
            <Button variant="outline" onClick={() => void load()} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              刷新检查
            </Button>
          </div>
        </section>

        {error && <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}

        {loading && !data ? (
          <div className="flex min-h-80 items-center justify-center rounded-lg border border-[--border-subtle] bg-white">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : (
          <>
            <section className="grid gap-3 md:grid-cols-3">
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">已就绪</p>
                <p className="mt-2 text-2xl font-bold text-[--success]">{passed}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">需确认</p>
                <p className="mt-2 text-2xl font-bold text-[--warning]">{warnings}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">待处理</p>
                <p className="mt-2 text-2xl font-bold text-destructive">{failed}</p>
              </div>
            </section>

            <section className="grid gap-3 xl:grid-cols-2">
              {checks.map((item) => (
                <Link key={item.title} href={item.href} className="rounded-lg border border-[--border-subtle] bg-white p-4 hover:border-[--border-hover] hover:bg-[--surface-hover]">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h2 className="font-semibold text-[--text-primary]">{item.title}</h2>
                      <p className="mt-1 text-sm text-[--text-secondary]">{item.detail}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {statusBadge(item.status)}
                      <ArrowRight className="h-4 w-4 text-[--text-muted]" />
                    </div>
                  </div>
                </Link>
              ))}
            </section>

            <section className="grid gap-3 rounded-lg border border-[--border-subtle] bg-white p-4 md:grid-cols-3">
              <Link href={`/${locale}/admin/api`} className="rounded-lg bg-[--surface] p-4 hover:bg-[--surface-hover]">
                <KeyRound className="h-5 w-5 text-primary" />
                <h3 className="mt-3 text-sm font-semibold">先补齐 API 渠道</h3>
                <p className="mt-1 text-xs text-[--text-muted]">文本、图片、视频、配音四个通道分别管理。</p>
              </Link>
              <Link href={`/${locale}/admin/finance`} className="rounded-lg bg-[--surface] p-4 hover:bg-[--surface-hover]">
                <WalletCards className="h-5 w-5 text-primary" />
                <h3 className="mt-3 text-sm font-semibold">再核对成本与积分</h3>
                <p className="mt-1 text-xs text-[--text-muted]">用户只看积分，后台看真实成本和利润空间。</p>
              </Link>
              <Link href={`/${locale}/admin/users`} className="rounded-lg bg-[--surface] p-4 hover:bg-[--surface-hover]">
                <ReceiptText className="h-5 w-5 text-primary" />
                <h3 className="mt-3 text-sm font-semibold">最后处理订单</h3>
                <p className="mt-1 text-xs text-[--text-muted]">确认到账后自动给用户账户增加积分。</p>
              </Link>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
