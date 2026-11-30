"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import { AlertTriangle, ArrowLeft, CheckCircle2, Coins, Download, FileUp, Loader2, MessageSquarePlus, Play, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-fetch";
import { formatCredits } from "@/lib/billing/credits";
import { useModelStore } from "@/stores/model-store";

type CustomerProject = {
  project: { id: string; title: string; status: string; finalVideoUrl: string | null };
  account: { balanceCredits: number };
  order: { code: string; label: string; description: string };
  status: {
    hasScript: boolean;
    canStart: boolean;
    exportReady: boolean;
    progressPercent: number;
    deliverableEpisodes: number;
    totalEpisodes: number;
    nextAction: string;
  };
  credits: {
    balanceCredits: number;
    estimatedStartCredits: number;
    suggestedDeliveryCredits: number;
    estimatedUseCredits: number;
  };
  delivery: {
    readyVideos: number;
    totalShots: number;
    readyAssets: number;
    totalAssets: number;
    blockers: number;
    warnings: number;
  };
  requests: Array<{ id: string; message: string; status: string; createdAt: string }>;
};

function requestStatusLabel(status: string) {
  const labels: Record<string, string> = {
    open: "待处理",
    reviewing: "复核中",
    resolved: "已完成",
    rejected: "已驳回",
  };
  return labels[status] || status;
}

export default function ClientProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: projectId } = use(params);
  const locale = useLocale();
  const [data, setData] = useState<CustomerProject | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [episodes, setEpisodes] = useState<Array<{ id: string; title: string }>>([]);
  const [oneClicking, setOneClicking] = useState(false);
  const [oneClickResult, setOneClickResult] = useState<{
    steps: Array<{ name: string; status: string; detail?: string }>;
    message?: string;
    finalVideoUrl?: string | null;
  } | null>(null);
  const getModelConfig = useModelStore((s) => s.getModelConfig);

  const loadProject = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/customer`);
      setData(await response.json() as CustomerProject);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  useEffect(() => {
    apiFetch(`/api/projects/${projectId}/episodes`)
      .then((response) => response.json())
      .then((list: unknown) => setEpisodes(Array.isArray(list) ? (list as Array<{ id: string; title: string }>) : []))
      .catch(() => setEpisodes([]));
  }, [projectId]);

  // 导入完成后自动触发一键出片（仅 Mock 模式；真实模型需手动点击，避免误扣费用）
  const autoRunRef = useRef(false);
  useEffect(() => {
    if (autoRunRef.current || oneClicking || !episodes.length) return;
    let pending: string | null = null;
    try {
      pending = sessionStorage.getItem("aicomic:oneClickPending");
    } catch {}
    if (pending !== projectId) return;
    autoRunRef.current = true;
    try {
      sessionStorage.removeItem("aicomic:oneClickPending");
    } catch {}
    if (getModelConfig().text?.protocol === "mock") {
      void runOneClick();
    }
  }, [episodes, oneClicking, projectId, getModelConfig]);

  async function startProduction() {
    setStarting(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/projects/${projectId}/workbench`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ continueUntilBlocked: true }),
      });
      setNotice("已开始制作，积分流水已记录。");
      await loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setStarting(false);
    }
  }

  async function submitReworkRequest() {
    setRequesting(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/projects/${projectId}/rework-requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      setMessage("");
      setNotice("修改需求已提交。");
      await loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRequesting(false);
    }
  }

  async function withdrawReworkRequest(requestId: string) {
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/projects/${projectId}/rework-requests/${requestId}`, { method: "DELETE" });
      setNotice("修改需求已撤回。");
      await loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  // One-click mock pipeline on the first episode: script → shots → frames → videos → assemble
  async function runOneClick() {
    if (!episodes.length || oneClicking) return;
    setOneClicking(true);
    setOneClickResult(null);
    setError(null);
    setNotice(null);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "one_click_pipeline",
          modelConfig: getModelConfig(),
          episodeId: episodes[0].id,
        }),
      });
      const result = await response.json() as {
        ok?: boolean;
        steps?: Array<{ name: string; status: string; detail?: string }>;
        message?: string;
        finalVideoUrl?: string | null;
        error?: string;
      };
      if (!response.ok) throw new Error(result.error || "一键出片失败");
      setOneClickResult({
        steps: result.steps || [],
        message: result.message,
        finalVideoUrl: result.finalVideoUrl,
      });
      setNotice(result.message || "一键出片完成");
      await loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setOneClicking(false);
    }
  }

  if (loading && !data) {
    return (
      <div className="flex min-h-[480px] items-center justify-center bg-[--surface]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-sm text-[--text-muted]">正在加载项目</p>
        </div>
      </div>
    );
  }

  const steps = ["上传剧本", "确认积分", "制作中", "验收", "交付"];
  const activeStep = data?.status.exportReady
    ? 4
    : data?.status.progressPercent
      ? Math.min(3, Math.max(1, Math.ceil(data.status.progressPercent / 34)))
      : data?.status.hasScript ? 1 : 0;
  const nextStepHref = !data?.status.hasScript
    ? `/${locale}/project/${projectId}/import`
    : data.status.totalEpisodes === 0
      ? `/${locale}/project/${projectId}/import`
    : data.status.exportReady
      ? `/api/projects/${projectId}/delivery/export`
      : data.status.progressPercent > 0
        ? `/${locale}/project/${projectId}/workbench`
        : data.status.canStart
          ? "#start-production"
          : `/${locale}/account/recharge`;
  const nextStepLabel = !data?.status.hasScript
    ? "上传剧本"
    : data.status.totalEpisodes === 0
      ? "确认剧本并开始"
    : data.status.exportReady
      ? "下载成片"
      : data.status.progressPercent > 0
        ? "查看制作进度"
        : data.status.canStart
          ? "开始制作"
          : "补充积分";

  return (
    <main className="min-h-[calc(100vh-3.5rem)] bg-[--surface] p-4 pb-20 lg:p-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-5">
        <section className="rounded-lg border border-[--border-subtle] bg-white p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="mb-3 flex items-center gap-2">
                <Badge variant="outline">客户项目</Badge>
                {data && <Badge variant={data.status.exportReady ? "success" : "secondary"}>{data.order.label}</Badge>}
              </div>
              <h1 className="font-display text-2xl font-bold text-[--text-primary]">{data?.project.title || "项目"}</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-[--text-secondary]">这里是客户项目页：上传剧本、确认积分、开始制作、查看进度、下载成片。</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/${locale}`}><Button variant="outline"><ArrowLeft className="h-4 w-4" />项目列表</Button></Link>
              <Button variant="outline" onClick={loadProject} disabled={loading || starting}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                刷新
              </Button>
            </div>
          </div>
        </section>

        {error && <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}
        {notice && <div className="rounded-lg border border-[--success]/30 bg-[--success]/5 p-4 text-sm text-[--success]">{notice}</div>}

        {data && (
          <>
            <section className="grid gap-3 md:grid-cols-4">
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">订单状态</p>
                <p className="mt-2 text-2xl font-bold">{data.order.label}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">制作额度</p>
                <p className="mt-2 text-2xl font-bold text-[--text-primary]">{formatCredits(data.credits.balanceCredits)}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">制作进度</p>
                <p className="mt-2 text-2xl font-bold">{data.status.progressPercent}%</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">可交付分集</p>
                <p className="mt-2 text-2xl font-bold">{data.status.deliverableEpisodes}/{data.status.totalEpisodes}</p>
              </div>
            </section>

            <section className="rounded-lg border border-primary/40 bg-primary/5 p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-primary">Mock 演示</p>
                  <h2 className="mt-1 text-lg font-bold text-[--text-primary]">一键出片</h2>
                  <p className="mt-1 text-sm text-[--text-secondary]">
                    自动完成：智能分镜 → 首尾帧 → 视频提示词 → 生成视频 → 合成成片
                  </p>
                  {oneClickResult && (
                    <div className="mt-3 space-y-1 text-xs">
                      {oneClickResult.steps.map((s) => (
                        <div key={s.name} className="flex items-center gap-2">
                          <span className={s.status === "ok" ? "text-emerald-600" : s.status === "skipped" ? "text-amber-600" : "text-red-600"}>
                            {s.status === "ok" ? "✓" : s.status === "skipped" ? "～" : "✗"}
                          </span>
                          <span className="font-medium text-[--text-secondary]">{s.name}</span>
                          <span className="text-[--text-muted]">{s.detail}</span>
                        </div>
                      ))}
                      {oneClickResult.message && <p className="text-[--text-muted]">{oneClickResult.message}</p>}
                    </div>
                  )}
                </div>
                <div className="flex flex-col items-start gap-2">
                  <Button onClick={runOneClick} disabled={oneClicking || episodes.length === 0} className="gap-1.5">
                    {oneClicking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                    {oneClicking ? "出片中…" : "一键出片"}
                  </Button>
                  {episodes.length === 0 && (
                    <p className="text-xs text-[--text-muted]">需要先导入剧本生成分集</p>
                  )}
                  {oneClickResult?.finalVideoUrl && (
                    <Link href={`/${locale}/project/${projectId}/episodes/${episodes[0].id}/preview`}>
                      <Button variant="outline" size="sm">查看成片</Button>
                    </Link>
                  )}
                </div>
              </div>
            </section>

            <section className="rounded-lg border border-[--border-subtle] bg-white p-5">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <p className="text-xs text-[--text-muted]">下一步</p>
                  <h2 className="mt-1 text-xl font-bold text-[--text-primary]">{data.status.nextAction}</h2>
                  <p className="mt-2 text-sm text-[--text-secondary]">本次预计消耗 {formatCredits(data.credits.estimatedStartCredits)}，当前余额 {formatCredits(data.credits.balanceCredits)}。</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {nextStepHref.startsWith("#") ? (
                    <Button id="start-production" onClick={startProduction} disabled={starting || !data.status.canStart}>
                      {starting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                      {nextStepLabel}
                    </Button>
                  ) : nextStepHref.startsWith("/api/") ? (
                    <a href={nextStepHref}><Button><Download className="h-4 w-4" />{nextStepLabel}</Button></a>
                  ) : (
                    <Link href={nextStepHref}><Button>{activeStep === 0 ? <FileUp className="h-4 w-4" /> : <Play className="h-4 w-4" />}{nextStepLabel}</Button></Link>
                  )}
                </div>
                <div className="grid min-w-full grid-cols-5 gap-1 text-center text-[10px] text-[--text-muted] lg:min-w-[420px]">
                  {steps.map((label, index) => (
                    <div key={label}>
                      <div className={`mb-2 h-2 rounded-full ${index <= activeStep ? "bg-primary" : "bg-[--border-subtle]"}`} />
                      {label}
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <section className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
              <div className="rounded-lg border border-[--border-subtle] bg-white p-5">
                <h2 className="text-base font-semibold text-[--text-primary]">制作流程</h2>
                <div className="mt-5 grid gap-3 md:grid-cols-3">
                  <Link href={`/${locale}/project/${projectId}/import`} className="rounded-lg border border-[--border-subtle] p-4 transition-colors hover:bg-[--surface]">
                    <FileUp className="h-5 w-5 text-primary" />
                    <h3 className="mt-3 text-sm font-semibold text-[--text-primary]">上传剧本</h3>
                    <p className="mt-1 text-xs leading-5 text-[--text-muted]">{data.status.hasScript ? "剧本已导入，可以继续制作。" : "支持 DOCX / PDF / TXT 文件。"}</p>
                  </Link>
                  <button
                    type="button"
                    onClick={startProduction}
                    disabled={!data.status.hasScript || !data.status.canStart || starting}
                    className="rounded-lg border border-[--border-subtle] p-4 text-left transition-colors enabled:hover:bg-[--surface] disabled:opacity-50"
                  >
                    {starting ? <Loader2 className="h-5 w-5 animate-spin text-primary" /> : <Play className="h-5 w-5 text-primary" />}
                    <h3 className="mt-3 text-sm font-semibold text-[--text-primary]">开始制作</h3>
                    <p className="mt-1 text-xs leading-5 text-[--text-muted]">{data.status.canStart ? "确认后扣除预计积分。" : "需要先上传剧本或补充积分。"}</p>
                  </button>
                  {data.status.hasScript && !data.status.canStart && !data.status.exportReady ? (
                    <Link href={`/${locale}/account/recharge`} className="rounded-lg border border-[--border-subtle] p-4 transition-colors hover:bg-[--surface]">
                      <Coins className="h-5 w-5 text-primary" />
                      <h3 className="mt-3 text-sm font-semibold text-[--text-primary]">补充积分</h3>
                      <p className="mt-1 text-xs leading-5 text-[--text-muted]">余额不足时先购买积分。</p>
                    </Link>
                  ) : (
                    <a href={`/api/projects/${projectId}/delivery/export`} className={`rounded-lg border border-[--border-subtle] p-4 transition-colors ${data.status.exportReady ? "hover:bg-[--surface]" : "pointer-events-none opacity-50"}`}>
                      <Download className="h-5 w-5 text-primary" />
                      <h3 className="mt-3 text-sm font-semibold text-[--text-primary]">下载成片</h3>
                      <p className="mt-1 text-xs leading-5 text-[--text-muted]">{data.status.exportReady ? "交付包已准备好。" : "成片完成后可下载。"}</p>
                    </a>
                  )}
                </div>

                <div className="mt-5 rounded-lg border border-[--border-subtle] bg-[--surface] p-4">
                  <div className="flex items-start gap-3">
                    {data.status.exportReady ? <CheckCircle2 className="mt-0.5 h-5 w-5 text-[--success]" /> : data.delivery.blockers > 0 ? <AlertTriangle className="mt-0.5 h-5 w-5 text-[--warning]" /> : <Coins className="mt-0.5 h-5 w-5 text-primary" />}
                    <div>
                      <h3 className="text-sm font-semibold text-[--text-primary]">项目状态</h3>
                      <p className="mt-1 text-sm leading-6 text-[--text-secondary]">{data.status.nextAction}</p>
                    </div>
                  </div>
                </div>
              </div>

              <aside className="space-y-5">
                <section className="rounded-lg border border-[--border-subtle] bg-white p-5">
                  <div className="flex items-center gap-2">
                    <MessageSquarePlus className="h-4 w-4 text-primary" />
                    <h2 className="text-base font-semibold text-[--text-primary]">修改需求</h2>
                  </div>
                  <textarea
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    rows={4}
                    className="mt-4 w-full rounded-lg border border-[--border-subtle] p-3 text-sm outline-none focus:border-primary"
                    placeholder="写下需要调整的地方，例如人物表情、节奏、字幕或画面问题。"
                  />
                  <Button className="mt-3 w-full" onClick={submitReworkRequest} disabled={requesting || !message.trim()}>
                    {requesting ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquarePlus className="h-4 w-4" />}
                    提交修改需求
                  </Button>
                </section>

                <section className="rounded-lg border border-[--border-subtle] bg-white p-5">
                  <h2 className="text-base font-semibold text-[--text-primary]">修改记录</h2>
                  <div className="mt-3 space-y-2">
                    {data.requests.length === 0 ? (
                      <p className="text-sm text-[--text-muted]">暂无修改需求。</p>
                    ) : data.requests.map((request) => (
                      <div key={request.id} className="rounded-md bg-[--surface] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant={request.status === "resolved" ? "success" : "warning"}>{requestStatusLabel(request.status)}</Badge>
                          <span className="text-[11px] text-[--text-muted]">{new Date(request.createdAt).toLocaleString("zh-CN")}</span>
                        </div>
                        <p className="mt-2 text-xs leading-5 text-[--text-secondary]">{request.message}</p>
                        {request.status === "open" && (
                          <button type="button" onClick={() => withdrawReworkRequest(request.id)} className="mt-2 text-xs font-medium text-primary hover:underline">
                            撤回申请
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              </aside>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
