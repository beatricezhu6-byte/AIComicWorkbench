"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { Coins, Loader2, RefreshCw, WalletCards } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ApiError, apiFetch } from "@/lib/api-fetch";
import { formatCredits } from "@/lib/billing/credits";
import type { CreditLedgerEntry } from "@/lib/billing/ledger";

type FinancePayload = {
  summary: {
    userCount: number;
    totalBalanceCredits: number;
    lifetimePurchasedCredits: number;
    lifetimeSpentCredits: number;
    todayRevenueCredits: number;
    todaySpentCredits: number;
    failedDebitsToday: number;
    projectedGrossCredits: number;
  };
  accounts: Array<{
    userId: string;
    balanceCredits: number;
    lifetimePurchasedCredits: number;
    lifetimeSpentCredits: number;
    lifetimeRefundedCredits: number;
  }>;
  transactions: CreditLedgerEntry[];
};

const transactionLabels: Record<string, string> = {
  grant: "赠送",
  purchase: "充值",
  debit: "扣费",
  refund: "退款",
  failed_debit: "扣费失败",
};

export default function AdminFinancePage() {
  const locale = useLocale();
  const [data, setData] = useState<FinancePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [userId, setUserId] = useState("");
  const [amountCredits, setAmountCredits] = useState(500);
  const [posting, setPosting] = useState(false);

  const loadFinance = useCallback(async () => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const response = await apiFetch("/api/admin/finance");
      setData((await response.json()) as FinancePayload);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) setForbidden(true);
      else setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFinance();
  }, [loadFinance]);

  async function recharge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPosting(true);
    setError(null);
    try {
      const response = await apiFetch("/api/admin/finance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, amountCredits, reason: "管理员手动充值" }),
      });
      setData((await response.json()) as FinancePayload);
      setUserId("");
      setAmountCredits(500);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPosting(false);
    }
  }

  if (forbidden) {
    return (
      <main className="p-4 lg:p-8">
        <section className="mx-auto max-w-3xl rounded-lg border border-[--warning]/30 bg-white p-6">
          <h1 className="text-xl font-bold text-[--text-primary]">需要管理员登录</h1>
          <p className="mt-2 text-sm text-[--text-secondary]">财务与成本只给管理员查看。</p>
          <a href={`/${locale}/admin/login?next=/${locale}/admin/finance`}>
            <Button className="mt-4">进入管理员登录</Button>
          </a>
        </section>
      </main>
    );
  }

  return (
    <main className="p-4 lg:p-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-5">
        <section className="flex flex-col gap-4 rounded-lg border border-[--border-subtle] bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <WalletCards className="h-5 w-5 text-primary" />
              <Badge variant="outline">管理员端</Badge>
            </div>
            <h1 className="font-display text-2xl font-bold text-[--text-primary]">财务与成本</h1>
            <p className="mt-1 text-sm text-[--text-secondary]">用户看到的是积分，后台这里查看充值、消耗、异常扣费和账户流水。</p>
          </div>
          <Button variant="outline" onClick={() => void loadFinance()} disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            刷新
          </Button>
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
                <p className="mt-2 text-2xl font-bold">{data.summary.userCount}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">总余额</p>
                <p className="mt-2 text-2xl font-bold">{formatCredits(data.summary.totalBalanceCredits)}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">今日充值积分</p>
                <p className="mt-2 text-2xl font-bold text-[--success]">{formatCredits(data.summary.todayRevenueCredits)}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">今日消耗积分</p>
                <p className="mt-2 text-2xl font-bold text-[--warning]">{formatCredits(data.summary.todaySpentCredits)}</p>
              </div>
            </section>

            <section className="grid gap-5 xl:grid-cols-[0.8fr_1.2fr]">
              <div className="space-y-5">
                <form onSubmit={recharge} className="rounded-lg border border-[--border-subtle] bg-white p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <Coins className="h-4 w-4 text-primary" />
                    <h2 className="text-sm font-semibold text-[--text-primary]">手动充值</h2>
                  </div>
                  <label className="text-xs text-[--text-muted]">用户 ID</label>
                  <input value={userId} onChange={(event) => setUserId(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-[--border-subtle] px-3 text-sm outline-none focus:border-primary" />
                  <label className="mt-3 block text-xs text-[--text-muted]">充值积分</label>
                  <input type="number" value={amountCredits} onChange={(event) => setAmountCredits(Number(event.target.value))} className="mt-1 h-10 w-full rounded-lg border border-[--border-subtle] px-3 text-sm outline-none focus:border-primary" />
                  <Button className="mt-4 w-full" disabled={posting || !userId || amountCredits <= 0}>
                    {posting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Coins className="h-4 w-4" />}
                    确认充值
                  </Button>
                </form>

                <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                  <h2 className="text-sm font-semibold text-[--text-primary]">账户排行</h2>
                  <div className="mt-3 space-y-2">
                    {data.accounts.slice(0, 8).map((account) => (
                      <button key={account.userId} type="button" onClick={() => setUserId(account.userId)} className="w-full rounded-md bg-[--surface] p-3 text-left text-xs hover:bg-[--surface-hover]">
                        <div className="flex justify-between gap-2">
                          <span className="truncate font-medium">{account.userId}</span>
                          <strong>{formatCredits(account.balanceCredits)}</strong>
                        </div>
                        <p className="mt-1 text-[--text-muted]">累计消耗 {formatCredits(account.lifetimeSpentCredits)}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-[--border-subtle] bg-white">
                <div className="border-b border-[--border-subtle] p-4">
                  <h2 className="text-sm font-semibold text-[--text-primary]">最近流水</h2>
                </div>
                <div className="divide-y divide-[--border-subtle]">
                  {data.transactions.length === 0 ? (
                    <p className="p-5 text-sm text-[--text-muted]">暂无流水。</p>
                  ) : data.transactions.map((item) => (
                    <div key={item.id} className="grid gap-2 p-4 text-sm md:grid-cols-[90px_1fr_120px_150px]">
                      <Badge variant={item.status === "failed" ? "destructive" : item.type === "debit" ? "warning" : "success"}>
                        {transactionLabels[item.type] ?? item.type}
                      </Badge>
                      <div>
                        <p className="font-medium text-[--text-primary]">{item.reason}</p>
                        <p className="text-xs text-[--text-muted]">{item.userId} / {item.projectTitle ? "客户项目扣费" : "账户流水"}</p>
                      </div>
                      <strong>{formatCredits(item.amountCredits)}</strong>
                      <span className="text-xs text-[--text-muted]">{new Date(item.createdAt).toLocaleString("zh-CN")}</span>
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
