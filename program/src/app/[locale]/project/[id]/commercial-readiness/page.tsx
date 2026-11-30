"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-fetch";
import type { CommercialReadinessGate, OfflineHardeningResult } from "@/lib/commercial-readiness/gate";

function statusLabel(status: CommercialReadinessGate["status"]): string {
  if (status === "READY_FOR_PAID_MODEL") return "可小批量付费验证";
  if (status === "BLOCKED") return "禁止烧钱";
  return "继续离线加固";
}

function itemIcon(status: string) {
  if (status === "PASSED") return <CheckCircle2 className="h-5 w-5 text-[--success]" />;
  if (status === "BLOCKED") return <XCircle className="h-5 w-5 text-destructive" />;
  return <AlertTriangle className="h-5 w-5 text-[--warning]" />;
}

function itemVariant(status: string) {
  if (status === "PASSED") return "success";
  if (status === "BLOCKED") return "destructive";
  return "warning";
}

export default function CommercialReadinessPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: projectId } = use(params);
  const locale = useLocale();
  const [gate, setGate] = useState<CommercialReadinessGate | null>(null);
  const [loading, setLoading] = useState(true);
  const [hardening, setHardening] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadGate = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/commercial-readiness`);
      if (!response.ok) throw new Error("加载商业就绪闸门失败");
      const data = await response.json() as CommercialReadinessGate;
      setGate(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  const runHardening = useCallback(async () => {
    setHardening(true);
    setMessage(null);
    setError(null);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/commercial-readiness`, { method: "POST" });
      if (!response.ok) throw new Error("离线加固失败");
      const data = await response.json() as OfflineHardeningResult;
      setGate(data.gate);
      setMessage(`已完成离线加固：补分镜 ${data.storyboardCreatedShots} 个，标准图就绪 ${data.visualReadySlots} 个，修复镜头 ${data.shotQaRepairedCount} 个。`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setHardening(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadGate();
  }, [loadGate]);

  const visibleItems = gate?.items.map((item) => {
    if (item.id !== "business") return item;
    return {
      ...item,
      label: "积分规则",
      detail: `预计消耗 ${gate.estimatedCredits.toLocaleString("zh-CN")} 积分，建议交付额度 ${gate.suggestedCredits.toLocaleString("zh-CN")} 积分。`,
      nextAction: item.status === "PASSED"
        ? "积分额度有足够安全空间。"
        : "先优化积分额度或降低调整风险。",
    };
  }) ?? [];

  if (loading && !gate) {
    return (
      <div className="flex min-h-[480px] items-center justify-center bg-[--surface]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-sm text-[--text-muted]">正在检查商业就绪度</p>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-[calc(100vh-3.5rem)] bg-[--surface] p-4 pb-20 lg:p-6">
      <div className="mx-auto flex max-w-7xl flex-col gap-5">
        <section className="flex flex-col gap-4 border-b border-[--border-subtle] pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              <Badge variant="outline">付费前闸门</Badge>
              {gate && <Badge variant={gate.paidModelAllowed ? "success" : gate.status === "BLOCKED" ? "destructive" : "warning"}>{statusLabel(gate.status)}</Badge>}
            </div>
            <h2 className="font-display text-2xl font-bold text-[--text-primary]">商业就绪检查</h2>
            <p className="mt-1 max-w-2xl text-sm text-[--text-secondary]">
              在接真实模型前统一检查：项目结构、离线流程、基础资产、标准图、镜头 QA、交付包和积分规则。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/${locale}/project/${projectId}/workbench`}>
              <Button variant="outline">
                <ArrowLeft className="h-4 w-4" />
                返回工作台
              </Button>
            </Link>
            <Button variant="outline" onClick={loadGate} disabled={loading || hardening}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              刷新
            </Button>
            <Button onClick={runHardening} disabled={hardening || gate?.paidModelAllowed}>
              {hardening ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              一键离线加固
            </Button>
          </div>
        </section>

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        )}
        {message && (
          <div className="rounded-lg border border-[--success]/30 bg-[--success]/5 px-4 py-3 text-sm text-[--success]">
            {message}
          </div>
        )}

        {gate && (
          <>
            <section className="grid gap-3 lg:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)]">
              <div className="rounded-lg border border-[--border-subtle] bg-white p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-[--text-muted]">商业就绪分</p>
                    <p className="mt-2 text-5xl font-bold text-[--text-primary]">{gate.score}</p>
                  </div>
                  <div className={gate.paidModelAllowed ? "text-[--success]" : "text-[--warning]"}>
                    <ShieldCheck className="h-12 w-12" />
                  </div>
                </div>
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-[--surface-hover]">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${gate.score}%` }} />
                </div>
                <p className="mt-4 text-sm leading-6 text-[--text-secondary]">{gate.nextAction}</p>
              </div>

              <div className="rounded-lg border border-[--border-subtle] bg-white p-5">
                <p className="text-sm font-semibold text-[--text-primary]">付费模型开关</p>
                <p className={gate.paidModelAllowed ? "mt-3 text-2xl font-bold text-[--success]" : "mt-3 text-2xl font-bold text-destructive"}>
                  {gate.paidModelAllowed ? "允许小批量验证" : "暂时不要烧钱"}
                </p>
                <p className="mt-3 text-sm leading-6 text-[--text-secondary]">
                  只有所有硬阻塞清零且总分达到 85 以上，才建议接真实模型。前台用积分表达制作额度。
                </p>
              </div>
            </section>

            <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {visibleItems.map((item) => (
                <article key={item.id} className="rounded-lg border border-[--border-subtle] bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-[--text-primary]">{item.label}</h3>
                        <Badge variant={itemVariant(item.status)}>{item.status === "PASSED" ? "通过" : item.status === "BLOCKED" ? "阻塞" : "提醒"}</Badge>
                      </div>
                      <p className="mt-2 text-2xl font-bold">{item.score}%</p>
                    </div>
                    {itemIcon(item.status)}
                  </div>
                  <p className="mt-3 text-xs leading-5 text-[--text-secondary]">{item.detail}</p>
                  <p className="mt-2 text-xs leading-5 text-[--text-muted]">{item.nextAction}</p>
                </article>
              ))}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
