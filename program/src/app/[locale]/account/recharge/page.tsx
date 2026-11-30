"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import { ArrowLeft, CheckCircle2, Clock3, Coins, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-fetch";
import { formatCredits } from "@/lib/billing/credits";
import type { PaymentOrderEntry } from "@/lib/billing/orders";
import type { BillingRule } from "@/lib/billing/rules";
import type { RechargePackage } from "@/lib/billing/packages";

type RechargePayload = {
  packages: RechargePackage[];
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

export default function RechargePage() {
  const locale = useLocale();
  const [packages, setPackages] = useState<RechargePackage[]>([]);
  const [orders, setOrders] = useState<PaymentOrderEntry[]>([]);
  const [rules, setRules] = useState<BillingRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [buying, setBuying] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [packagesResponse, rulesResponse] = await Promise.all([
        apiFetch("/api/billing/recharge"),
        apiFetch("/api/billing/rules"),
      ]);
      const packagesData = await packagesResponse.json() as RechargePayload;
      const rulesData = await rulesResponse.json() as { rules: BillingRule[] };
      setPackages(packagesData.packages);
      setOrders(packagesData.orders);
      setRules(rulesData.rules);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function buy(packageId: string) {
    setBuying(packageId);
    setError(null);
    setNotice(null);
    try {
      const response = await apiFetch("/api/billing/recharge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packageId }),
      });
      const data = await response.json() as { order: PaymentOrderEntry };
      setOrders((items) => [data.order, ...items]);
      setNotice("订单已提交。管理员确认收款后，积分会自动到账。");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBuying(null);
    }
  }

  return (
    <main className="min-h-[calc(100vh-3.5rem)] bg-[--surface] p-4 lg:p-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-5">
        <section className="rounded-lg border border-[--border-subtle] bg-white p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="mb-2 flex items-center gap-2">
                <Coins className="h-5 w-5 text-primary" />
                <Badge variant="outline">账户充值</Badge>
              </div>
              <h1 className="font-display text-2xl font-bold text-[--text-primary]">购买制作积分</h1>
              <p className="mt-1 max-w-2xl text-sm text-[--text-secondary]">当前支持手动确认到账。后续接入微信/支付宝后，会自动完成订单确认。</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/${locale}/account/credits`}><Button variant="outline"><ArrowLeft className="h-4 w-4" />我的积分</Button></Link>
              <Button variant="outline" onClick={load} disabled={loading}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                刷新
              </Button>
            </div>
          </div>
        </section>

        {error && <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}
        {notice && <div className="rounded-lg border border-[--success]/30 bg-[--success]/5 p-4 text-sm text-[--success]">{notice}</div>}

        <section className="grid gap-4 md:grid-cols-3">
          {packages.map((item) => (
            <article key={item.id} className="flex flex-col rounded-lg border border-[--border-subtle] bg-white p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[--text-primary]">{item.name}</h2>
                  <p className="mt-1 text-xs leading-5 text-[--text-muted]">{item.description}</p>
                </div>
                <Badge variant="secondary">{item.priceLabel}</Badge>
              </div>
              <p className="mt-5 text-3xl font-bold text-[--text-primary]">{formatCredits(item.credits + item.bonusCredits)}</p>
              <p className="mt-2 text-xs text-[--text-muted]">基础 {formatCredits(item.credits)}{item.bonusCredits > 0 ? `，赠送 ${formatCredits(item.bonusCredits)}` : ""}</p>
              <Button className="mt-5 w-full" onClick={() => buy(item.id)} disabled={!!buying}>
                {buying === item.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                提交订单
              </Button>
            </article>
          ))}
        </section>

        <section className="grid gap-5 xl:grid-cols-[1fr_0.9fr]">
          <div className="rounded-lg border border-[--border-subtle] bg-white">
            <div className="flex items-center gap-2 border-b border-[--border-subtle] p-4">
              <Clock3 className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold text-[--text-primary]">我的充值订单</h2>
            </div>
            <div className="divide-y divide-[--border-subtle]">
              {orders.length === 0 ? (
                <p className="p-5 text-sm text-[--text-muted]">暂无订单。</p>
              ) : orders.map((order) => (
                <div key={order.id} className="grid gap-2 p-4 text-sm md:grid-cols-[110px_1fr_120px_160px] md:items-center">
                  <Badge variant={order.status === "paid" ? "success" : order.status === "pending" ? "warning" : "secondary"}>
                    {orderStatusLabel(order.status)}
                  </Badge>
                  <div>
                    <p className="font-medium text-[--text-primary]">{order.packageName}</p>
                    <p className="text-xs text-[--text-muted]">订单号 {order.id}</p>
                  </div>
                  <strong>{formatCredits(order.totalCredits)}</strong>
                  <span className="text-xs text-[--text-muted]">{new Date(order.createdAt).toLocaleString("zh-CN")}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-[--border-subtle] bg-white p-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold text-[--text-primary]">扣费说明</h2>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {rules.map((rule) => (
                <div key={rule.id} className="rounded-md bg-[--surface] p-3">
                  <p className="text-xs font-semibold text-[--text-primary]">{rule.label}</p>
                  <p className="mt-2 text-lg font-bold">{formatCredits(rule.credits)}</p>
                  <p className="mt-1 text-[11px] text-[--text-muted]">{rule.unit}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
