"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock3,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UsersRound,
  WalletCards,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ApiError, apiFetch } from "@/lib/api-fetch";
import { formatCredits } from "@/lib/billing/credits";
import type { ModelUsageEntry } from "@/lib/admin/model-usage";
import type { UserActivityEntry } from "@/lib/admin/activity";
import type { PublicModelApiConfig } from "@/lib/admin/system-config";
import type { PaymentOrderEntry } from "@/lib/billing/orders";

type AdminUser = {
  id: string;
  name: string;
  phone: string;
  email: string;
  role: "user" | "admin";
  status: "active" | "disabled";
  balanceCredits: number;
  lifetimePurchasedCredits: number;
  lifetimeSpentCredits: number;
  createdAt: string;
};

type AdminControlPayload = {
  configs: PublicModelApiConfig[];
  activities: UserActivityEntry[];
  finance: {
    userCount: number;
    totalBalanceCredits: number;
    lifetimePurchasedCredits: number;
    lifetimeSpentCredits: number;
    todayRevenueCredits: number;
    todaySpentCredits: number;
    failedDebitsToday: number;
    projectedGrossCredits: number;
  };
  users: AdminUser[];
  orders: PaymentOrderEntry[];
  modelUsage: ModelUsageEntry[];
  modelUsageSummary: {
    estimatedCostCents: number;
    actualCostCents: number;
    creditsCharged: number;
    failedCount: number;
  };
};

const channelLabels: Record<string, string> = {
  text: "文本",
  image: "图片",
  video: "视频",
  tts: "配音",
};

const activityLabels: Record<string, string> = {
  "project.create": "创建订单项目",
  "script.upload": "客户上传",
  "workflow.run": "客户制作",
  "workflow.failed": "制作异常",
  "billing.recharge": "用户充值",
  "billing.order.create": "提交订单",
  "billing.order.confirm": "确认到账",
  "billing.order.webhook": "支付回调",
  "admin.config.update": "后台配置",
};

function formatMoney(cents: number) {
  return `￥${(Math.max(0, cents) / 100).toFixed(2)}`;
}

function orderStatusLabel(status: PaymentOrderEntry["status"]) {
  const labels: Record<PaymentOrderEntry["status"], string> = {
    pending: "待确认",
    paid: "已到账",
    cancelled: "已取消",
  };
  return labels[status] ?? status;
}

export default function AdminControlPage() {
  const locale = useLocale();
  const [data, setData] = useState<AdminControlPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const response = await apiFetch("/api/admin/control");
      setData((await response.json()) as AdminControlPayload);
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

  async function confirmOrder(orderId: string) {
    setConfirming(orderId);
    setError(null);
    try {
      const response = await apiFetch("/api/admin/control", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "confirmOrder", orderId }),
      });
      const payload = (await response.json()) as Pick<
        AdminControlPayload,
        "orders" | "activities" | "finance" | "modelUsage" | "modelUsageSummary"
      >;
      setData((current) => (current ? { ...current, ...payload } : current));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setConfirming(null);
    }
  }

  const pendingOrders = data?.orders.filter((order) => order.status === "pending") ?? [];
  const disabledChannels = data?.configs.filter((config) => !config.enabled || !config.hasApiKey).length ?? 0;
  const latestActivities = useMemo(
    () => (data?.activities ?? [])
      .filter((item) => item.type.startsWith("billing.") || item.type.startsWith("admin."))
      .slice(0, 8),
    [data],
  );

  if (forbidden) {
    return (
      <main className="p-4 lg:p-8">
        <section className="mx-auto max-w-3xl rounded-lg border border-[--warning]/30 bg-white p-6">
          <h1 className="text-xl font-bold text-[--text-primary]">需要管理员登录</h1>
          <p className="mt-2 text-sm text-[--text-secondary]">后台只给管理员使用，用户端不会显示这里的内容。</p>
          <Link href={`/${locale}/admin/login?next=/${locale}/admin/control`}>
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
                <ShieldCheck className="h-5 w-5 text-blue-600" />
                <Badge variant="outline">管理员端</Badge>
              </div>
              <h1 className="font-display text-2xl font-bold text-[--text-primary]">总览控制台</h1>
              <p className="mt-1 text-sm text-[--text-secondary]">
                先看待确认订单、渠道状态、积分消耗和成本记录，再进入对应模块处理。
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/${locale}/admin/readiness`}>
                <Button variant="outline"><ShieldAlert className="h-4 w-4" />上线检查</Button>
              </Link>
              <Button variant="outline" onClick={() => void load()} disabled={loading}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                刷新
              </Button>
            </div>
          </div>
        </section>

        {error && <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}

        {loading && !data ? (
          <div className="flex min-h-80 items-center justify-center rounded-lg border border-[--border-subtle] bg-white">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : data ? (
          <>
            <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">用户数</p>
                <p className="mt-2 text-2xl font-bold">{data.finance.userCount}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">待确认订单</p>
                <p className="mt-2 text-2xl font-bold text-[--warning]">{pendingOrders.length}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">渠道待完善</p>
                <p className="mt-2 text-2xl font-bold">{disabledChannels}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">真实成本记录</p>
                <p className="mt-2 text-2xl font-bold">{formatMoney(data.modelUsageSummary.actualCostCents)}</p>
              </div>
            </section>

            <section className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
              <div id="orders" className="rounded-lg border border-[--border-subtle] bg-white">
                <div className="flex items-center gap-2 border-b border-[--border-subtle] p-4">
                  <Clock3 className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-semibold">待办订单</h2>
                  <Link href={`/${locale}/admin/finance`} className="ml-auto text-xs text-primary">查看财务</Link>
                </div>
                <div className="divide-y divide-[--border-subtle]">
                  {data.orders.length === 0 ? (
                    <p className="p-5 text-sm text-[--text-muted]">暂无订单。</p>
                  ) : data.orders.slice(0, 8).map((order) => (
                    <div key={order.id} className="grid gap-2 p-4 text-sm md:grid-cols-[90px_1fr_120px_110px] md:items-center">
                      <Badge variant={order.status === "paid" ? "success" : order.status === "pending" ? "warning" : "secondary"}>
                        {orderStatusLabel(order.status)}
                      </Badge>
                      <div>
                        <p className="font-medium">{order.packageName}</p>
                        <p className="text-xs text-[--text-muted]">{order.userId} / {order.id}</p>
                      </div>
                      <strong>{formatCredits(order.totalCredits)}</strong>
                      {order.status === "pending" ? (
                        <Button size="sm" onClick={() => void confirmOrder(order.id)} disabled={!!confirming}>
                          {confirming === order.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                          确认到账
                        </Button>
                      ) : (
                        <span className="text-xs text-[--text-muted]">{order.paidAt ? new Date(order.paidAt).toLocaleString("zh-CN") : "-"}</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div id="users" className="rounded-lg border border-[--border-subtle] bg-white">
                <div className="flex items-center gap-2 border-b border-[--border-subtle] p-4">
                  <UsersRound className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-semibold">用户概览</h2>
                </div>
                <div className="divide-y divide-[--border-subtle]">
                  {data.users.slice(0, 8).map((user) => (
                    <div key={user.id} className="grid gap-1 p-4 text-sm">
                      <div className="flex items-center justify-between gap-3">
                        <strong>{user.name}</strong>
                        <Badge variant={user.role === "admin" ? "secondary" : "outline"}>{user.role === "admin" ? "管理员" : "客户"}</Badge>
                      </div>
                      <p className="text-xs text-[--text-muted]">{user.phone || user.email || user.id}</p>
                      <p className="text-xs text-[--text-secondary]">
                        余额 {formatCredits(user.balanceCredits)} / 已充值 {formatCredits(user.lifetimePurchasedCredits)} / 已消耗 {formatCredits(user.lifetimeSpentCredits)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <section className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
              <div className="rounded-lg border border-[--border-subtle] bg-white">
                <div className="flex items-center gap-2 border-b border-[--border-subtle] p-4">
                  <KeyRound className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-semibold">API 渠道状态</h2>
                  <Link href={`/${locale}/admin/api`} className="ml-auto inline-flex items-center gap-1 text-xs text-primary">
                    管理渠道 <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <div className="grid gap-3 p-4 sm:grid-cols-2">
                  {data.configs.map((config) => (
                    <div key={config.channel} className="rounded-lg border border-[--border-subtle] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-sm">{channelLabels[config.channel] ?? config.channel}</strong>
                        <Badge variant={config.enabled && config.hasApiKey ? "success" : "warning"}>
                          {config.enabled && config.hasApiKey ? "可用" : "待配置"}
                        </Badge>
                      </div>
                      <p className="mt-2 truncate text-xs text-[--text-muted]">{config.provider || "未设置"} / {config.modelId || "未设置模型"}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-[--border-subtle] bg-white">
                <div className="flex items-center gap-2 border-b border-[--border-subtle] p-4">
                  <Activity className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-semibold">最近运营动态</h2>
                  <Link href={`/${locale}/admin/logs`} className="ml-auto text-xs text-primary">查看日志</Link>
                </div>
                <div className="divide-y divide-[--border-subtle]">
                  {latestActivities.length === 0 ? (
                    <p className="p-5 text-sm text-[--text-muted]">暂无动态。</p>
                  ) : latestActivities.map((item) => (
                    <div key={item.id} className="grid gap-1 p-4 text-sm md:grid-cols-[100px_1fr_150px] md:items-center">
                      <Badge variant="outline">{activityLabels[item.type] ?? item.type}</Badge>
                      <div>
                        <p className="font-medium">{item.title}</p>
                        <p className="text-xs text-[--text-muted]">{item.userId} / 账户与订单</p>
                      </div>
                      <span className="text-xs text-[--text-muted]">{new Date(item.createdAt).toLocaleString("zh-CN")}</span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <section className="grid gap-3 rounded-lg border border-[--border-subtle] bg-white p-4 md:grid-cols-3">
              <Link href={`/${locale}/admin/finance`} className="rounded-lg bg-[--surface] p-4 hover:bg-[--surface-hover]">
                <WalletCards className="h-5 w-5 text-primary" />
                <h3 className="mt-3 text-sm font-semibold">财务与成本</h3>
                <p className="mt-1 text-xs text-[--text-muted]">查看充值、积分流水和真实模型成本。</p>
              </Link>
              <Link href={`/${locale}/admin/api`} className="rounded-lg bg-[--surface] p-4 hover:bg-[--surface-hover]">
                <KeyRound className="h-5 w-5 text-primary" />
                <h3 className="mt-3 text-sm font-semibold">API 渠道管理</h3>
                <p className="mt-1 text-xs text-[--text-muted]">配置文本、图片、视频和配音通道。</p>
              </Link>
              <Link href={`/${locale}/admin/logs`} className="rounded-lg bg-[--surface] p-4 hover:bg-[--surface-hover]">
                <BarChart3 className="h-5 w-5 text-primary" />
                <h3 className="mt-3 text-sm font-semibold">日志审计</h3>
                <p className="mt-1 text-xs text-[--text-muted]">追踪收款、积分和后台配置变更。</p>
              </Link>
            </section>
          </>
        ) : null}
      </div>
    </main>
  );
}
