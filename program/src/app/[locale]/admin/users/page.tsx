"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock3, Loader2, RefreshCw, ReceiptText, UsersRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ApiError, apiFetch } from "@/lib/api-fetch";
import { formatCredits } from "@/lib/billing/credits";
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

type UsersPayload = {
  users: AdminUser[];
  orders: PaymentOrderEntry[];
};

function orderStatusLabel(status: PaymentOrderEntry["status"]) {
  const labels: Record<PaymentOrderEntry["status"], string> = {
    pending: "待确认",
    paid: "已到账",
    cancelled: "已取消",
  };
  return labels[status] ?? status;
}

export default function AdminUsersPage() {
  const [data, setData] = useState<UsersPayload | null>(null);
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
      setData((await response.json()) as UsersPayload);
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
      const payload = (await response.json()) as Pick<UsersPayload, "orders">;
      setData((current) => (current ? { ...current, orders: payload.orders } : current));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setConfirming(null);
    }
  }

  const pendingOrders = useMemo(() => data?.orders.filter((order) => order.status === "pending") ?? [], [data]);
  const payingUsers = useMemo(() => data?.users.filter((user) => user.lifetimePurchasedCredits > 0).length ?? 0, [data]);
  if (forbidden) {
    return (
      <main className="p-4 lg:p-8">
        <section className="mx-auto max-w-3xl rounded-lg border border-[--warning]/30 bg-white p-6">
          <h1 className="text-xl font-bold text-[--text-primary]">需要管理员登录</h1>
          <p className="mt-2 text-sm text-[--text-secondary]">用户与订单只给管理员查看。</p>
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
                <ReceiptText className="h-5 w-5 text-blue-600" />
                <Badge variant="outline">管理员端</Badge>
              </div>
              <h1 className="font-display text-2xl font-bold text-[--text-primary]">用户与订单</h1>
              <p className="mt-1 text-sm text-[--text-secondary]">集中查看客户账户、积分余额、充值记录和待确认订单。</p>
            </div>
            <Button variant="outline" onClick={() => void load()} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              刷新
            </Button>
          </div>
        </section>

        {error && <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}

        {loading && !data ? (
          <div className="flex min-h-80 items-center justify-center rounded-lg border border-[--border-subtle] bg-white">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : data ? (
          <>
            <section className="grid gap-3 md:grid-cols-3">
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">客户数量</p>
                <p className="mt-2 text-2xl font-bold">{data.users.filter((user) => user.role !== "admin").length}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">付费账户</p>
                <p className="mt-2 text-2xl font-bold text-[--success]">{payingUsers}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">待确认订单</p>
                <p className="mt-2 text-2xl font-bold text-[--warning]">{pendingOrders.length}</p>
              </div>
            </section>

            <section className="grid gap-5 xl:grid-cols-[1fr_1fr]">
              <div className="rounded-lg border border-[--border-subtle] bg-white">
                <div className="flex items-center gap-2 border-b border-[--border-subtle] p-4">
                  <Clock3 className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-semibold">充值订单</h2>
                  <span className="ml-auto text-xs text-[--text-muted]">{data.orders.length} 笔</span>
                </div>
                <div className="divide-y divide-[--border-subtle]">
                  {data.orders.length === 0 ? (
                    <p className="p-5 text-sm text-[--text-muted]">暂无订单。</p>
                  ) : data.orders.map((order) => (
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

              <div className="rounded-lg border border-[--border-subtle] bg-white">
                <div className="flex items-center gap-2 border-b border-[--border-subtle] p-4">
                  <UsersRound className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-semibold">用户账户</h2>
                  <span className="ml-auto text-xs text-[--text-muted]">{data.users.length} 个</span>
                </div>
                <div className="divide-y divide-[--border-subtle]">
                  {data.users.map((user) => (
                    <div key={user.id} className="grid gap-2 p-4 text-sm">
                      <div className="flex items-center justify-between gap-3">
                        <strong>{user.name}</strong>
                        <Badge variant={user.role === "admin" ? "secondary" : "outline"}>{user.role === "admin" ? "管理员" : "客户"}</Badge>
                      </div>
                      <p className="text-xs text-[--text-muted]">{user.phone || user.email || user.id}</p>
                      <div className="grid grid-cols-3 gap-2 text-xs text-[--text-secondary]">
                        <span>余额 {formatCredits(user.balanceCredits)}</span>
                        <span>已充值 {formatCredits(user.lifetimePurchasedCredits)}</span>
                        <span>已消耗 {formatCredits(user.lifetimeSpentCredits)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </>
        ) : null}
      </div>
    </main>
  );
}
