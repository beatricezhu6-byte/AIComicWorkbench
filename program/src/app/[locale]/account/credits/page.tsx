"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import { ArrowLeft, Loader2, Plus, RefreshCw, ReceiptText, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-fetch";
import { formatCredits } from "@/lib/billing/credits";
import type { CreditAccountSummary, CreditLedgerEntry } from "@/lib/billing/ledger";

type BillingPayload = {
  account: CreditAccountSummary;
  transactions: CreditLedgerEntry[];
};

function typeLabel(type: CreditLedgerEntry["type"]) {
  const labels: Record<CreditLedgerEntry["type"], string> = {
    grant: "赠送",
    purchase: "充值",
    debit: "制作消耗",
    refund: "退回",
    failed_debit: "扣费失败",
  };
  return labels[type] ?? type;
}

export default function UserCreditsPage() {
  const locale = useLocale();
  const [data, setData] = useState<BillingPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBilling = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiFetch("/api/billing/account");
      setData(await response.json() as BillingPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBilling();
  }, [loadBilling]);

  return (
    <main className="min-h-[calc(100vh-3.5rem)] bg-[--surface] p-4 lg:p-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-5">
        <section className="rounded-lg border border-[--border-subtle] bg-white p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Wallet className="h-6 w-6" />
              </div>
              <div>
                <Badge variant="outline">账户中心</Badge>
                <h1 className="mt-3 font-display text-2xl font-bold text-[--text-primary]">我的积分</h1>
                <p className="mt-1 text-sm text-[--text-secondary]">查看余额、制作消耗、充值到账和退回记录。</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/${locale}`}><Button variant="outline"><ArrowLeft className="h-4 w-4" />项目列表</Button></Link>
              <Link href={`/${locale}/account/recharge`}><Button><Plus className="h-4 w-4" />充值积分</Button></Link>
              <Button variant="outline" onClick={loadBilling} disabled={loading}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                刷新
              </Button>
            </div>
          </div>
        </section>

        {error && <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}

        {data && (
          <>
            <section className="grid gap-3 md:grid-cols-4">
              <div className="rounded-lg border border-[--border-subtle] bg-white p-5 md:col-span-2">
                <p className="text-xs text-[--text-muted]">当前可用余额</p>
                <p className="mt-3 text-4xl font-bold text-[--text-primary]">{formatCredits(data.account.balanceCredits)}</p>
                <p className="mt-3 text-xs text-[--text-muted]">制作项目时只展示积分，不向客户展示真实 API 成本。</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-5">
                <p className="text-xs text-[--text-muted]">累计制作消耗</p>
                <p className="mt-3 text-2xl font-bold">{formatCredits(data.account.lifetimeSpentCredits)}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-5">
                <p className="text-xs text-[--text-muted]">累计充值到账</p>
                <p className="mt-3 text-2xl font-bold text-[--success]">{formatCredits(data.account.lifetimePurchasedCredits)}</p>
              </div>
            </section>

            <section className="rounded-lg border border-[--border-subtle] bg-white">
              <div className="flex items-center justify-between border-b border-[--border-subtle] p-4">
                <div className="flex items-center gap-2">
                  <ReceiptText className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-semibold text-[--text-primary]">积分流水</h2>
                </div>
                <span className="text-xs text-[--text-muted]">最近 {data.transactions.length} 条</span>
              </div>
              <div className="divide-y divide-[--border-subtle]">
                {data.transactions.length === 0 ? (
                  <p className="p-6 text-sm text-[--text-muted]">暂无流水。</p>
                ) : data.transactions.map((item) => (
                  <div key={item.id} className="grid gap-2 p-4 text-sm md:grid-cols-[120px_1fr_130px_160px] md:items-center">
                    <Badge variant={item.status === "failed" ? "destructive" : item.type === "debit" ? "warning" : "success"}>
                      {typeLabel(item.type)}
                    </Badge>
                    <div>
                      <p className="font-medium text-[--text-primary]">{item.reason}</p>
                      <p className="text-xs text-[--text-muted]">{item.projectTitle || "账户"} / {new Date(item.createdAt).toLocaleString("zh-CN")}</p>
                    </div>
                    <strong className={item.type === "debit" ? "text-[--warning]" : "text-[--success]"}>
                      {item.type === "debit" ? "-" : "+"}{formatCredits(item.amountCredits)}
                    </strong>
                    <span className="text-xs text-[--text-muted]">余额 {formatCredits(item.balanceAfterCredits)}</span>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {loading && !data && (
          <div className="flex min-h-64 items-center justify-center rounded-lg border border-[--border-subtle] bg-white">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        )}
      </div>
    </main>
  );
}
