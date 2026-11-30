"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import { ArrowLeft, LockKeyhole, RefreshCw, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ApiError, apiFetch } from "@/lib/api-fetch";
import type { CommercialReadinessGate } from "@/lib/commercial-readiness/gate";
import type { WorkbenchCommercialForecast, WorkbenchStats } from "@/lib/episode-workflow";

type AdminCostsPayload = {
  project: { title: string };
  stats: WorkbenchStats;
  forecast: WorkbenchCommercialForecast;
  quote: WorkbenchCommercialForecast;
  readiness: Pick<CommercialReadinessGate, "score" | "status" | "paidModelAllowed" | "nextAction" | "items">;
};

function yuan(cents: number): string {
  return `¥${(cents / 100).toFixed(2)}`;
}

export default function AdminCostsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: projectId } = use(params);
  const locale = useLocale();
  const [data, setData] = useState<AdminCostsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCosts = useCallback(async () => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const response = await apiFetch(`/api/admin/projects/${projectId}/costs`);
      setData(await response.json() as AdminCostsPayload);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setForbidden(true);
      } else {
        setError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadCosts();
  }, [loadCosts]);

  const loginHref = `/${locale}/login?next=/${locale}/admin/project/${projectId}/costs`;

  return (
    <main className="min-h-[calc(100vh-3.5rem)] bg-[--surface] p-4 pb-20 lg:p-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-5">
        <section className="flex flex-col gap-4 border-b border-[--border-subtle] pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <LockKeyhole className="h-5 w-5 text-primary" />
              <Badge variant="outline">管理员端</Badge>
              <Badge variant="secondary">内部成本不可给用户看</Badge>
            </div>
            <h1 className="font-display text-2xl font-bold text-[--text-primary]">成本与利润后台</h1>
            <p className="mt-1 text-sm text-[--text-secondary]">
              这里显示真实金额、报价线、毛利率和付费模型放行判断。用户端只显示积分。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/${locale}/project/${projectId}/workbench`}>
              <Button variant="outline">
                <ArrowLeft className="h-4 w-4" />
                返回工作台
              </Button>
            </Link>
            <Button variant="outline" onClick={loadCosts} disabled={loading}>
              <RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
              刷新
            </Button>
          </div>
        </section>

        {forbidden && (
          <section className="rounded-lg border border-[--warning]/30 bg-[--warning]/5 p-5">
            <h2 className="text-base font-semibold text-[--text-primary]">需要管理员登录</h2>
            <p className="mt-2 text-sm text-[--text-secondary]">普通用户不能看到真实成本和利润数据。</p>
            <Link href={loginHref}>
              <Button className="mt-4">去管理员登录</Button>
            </Link>
          </section>
        )}

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        )}

        {data && !forbidden && (
          <>
            <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">预计真实成本</p>
                <p className="mt-2 text-2xl font-bold">{yuan(data.forecast.estimatedRealSpendCents)}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">最低报价线</p>
                <p className="mt-2 text-2xl font-bold">{yuan(data.forecast.minimumQuoteCents)}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">建议报价</p>
                <p className="mt-2 text-2xl font-bold text-[--success]">{yuan(data.forecast.suggestedQuoteCents)}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">预计毛利</p>
                <p className="mt-2 text-2xl font-bold">{yuan(data.forecast.expectedGrossProfitCents)}</p>
              </div>
            </section>

            <section className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
              <div className="rounded-lg border border-[--border-subtle] bg-white p-5">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-primary" />
                  <h2 className="text-base font-semibold text-[--text-primary]">付费模型闸门</h2>
                  <Badge variant={data.readiness.paidModelAllowed ? "success" : "warning"}>
                    {data.readiness.score} 分
                  </Badge>
                </div>
                <p className="mt-3 text-sm leading-6 text-[--text-secondary]">{data.readiness.nextAction}</p>
                <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-md bg-[--surface] p-3">
                    <p className="text-[--text-muted]">分集</p>
                    <strong>{data.stats.deliverableEpisodes}/{data.stats.totalEpisodes}</strong>
                  </div>
                  <div className="rounded-md bg-[--surface] p-3">
                    <p className="text-[--text-muted]">返工项</p>
                    <strong>{data.stats.reworkItems}</strong>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-[--border-subtle] bg-white p-5">
                <h2 className="text-base font-semibold text-[--text-primary]">成本假设</h2>
                <div className="mt-3 space-y-2">
                  {data.forecast.assumptions.map((item) => (
                    <p key={item} className="rounded-md bg-[--surface] px-3 py-2 text-xs leading-5 text-[--text-secondary]">
                      {item}
                    </p>
                  ))}
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
