"use client";

import { use, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import {
  AlertTriangle,
  CheckCircle2,
  CircleDollarSign,
  Clapperboard,
  Database,
  Eye,
  Film,
  ImageIcon,
  Loader2,
  MapIcon,
  PackageCheck,
  Play,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  Timer,
  Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-fetch";
import { formatCredits } from "@/lib/billing/credits";
import { uploadUrl } from "@/lib/utils/upload-url";
import type {
  EpisodeDeliveryStatus,
  EpisodeWorkflowStep,
  ProjectWorkbench,
  WorkbenchEpisodeRow,
  WorkbenchReworkItem,
} from "@/lib/episode-workflow";

const stageLabels: Record<EpisodeWorkflowStep, string> = {
  SCRIPT: "剧本",
  SCRIPT_QA: "剧本质检",
  ASSETS: "资产",
  ASSET_QA: "资产质检",
  STORYBOARD: "分镜",
  STORYBOARD_QA: "分镜质检",
  FRAME: "画面",
  FRAME_QA: "画面质检",
  VIDEO: "视频",
  VIDEO_QA: "视频质检",
  VOICE: "配音",
  AUDIO_QA: "音频质检",
  ASSEMBLE: "合片",
  FINAL_QA: "成片质检",
  DONE: "完成",
};

function deliveryLabel(status: EpisodeDeliveryStatus): string {
  switch (status) {
    case "DELIVERABLE":
      return "可交付";
    case "NEEDS_REVIEW":
      return "待复核";
    case "BLOCKED":
      return "已阻塞";
    case "IN_PROGRESS":
      return "生产中";
    case "WAITING_ON_QUEUE":
      return "排队中";
    case "READY_TO_START":
      return "可开始";
  }
}

function deliveryVariant(status: EpisodeDeliveryStatus) {
  switch (status) {
    case "DELIVERABLE":
      return "success";
    case "NEEDS_REVIEW":
    case "BLOCKED":
      return "destructive";
    case "IN_PROGRESS":
    case "WAITING_ON_QUEUE":
      return "warning";
    default:
      return "default";
  }
}

function stepTone(episode: WorkbenchEpisodeRow, step: EpisodeWorkflowStep): string {
  const status = episode.workflowState[step].status;
  if (status === "PASSED") return "bg-[--success]";
  if (status === "RUNNING" || status === "RETRYING") return "bg-[--warning]";
  if (status === "FAILED" || status === "NEEDS_REVIEW") return "bg-destructive";
  return "bg-[--border-subtle]";
}

function reworkTone(item: WorkbenchReworkItem): string {
  return item.severity === "BLOCKER"
    ? "border-destructive/30 bg-destructive/5 text-destructive"
    : "border-[--warning]/30 bg-[--warning]/5 text-[#B45309]";
}

export default function ProjectWorkbenchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: projectId } = use(params);
  const locale = useLocale();
  const [workbench, setWorkbench] = useState<ProjectWorkbench | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState<string | null>(null);
  const [storyboardFixing, setStoryboardFixing] = useState(false);
  const [storyboardFixMessage, setStoryboardFixMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadWorkbench = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/workbench`);
      const data = await response.json() as ProjectWorkbench;
      setWorkbench(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  async function startMock(episodeIds?: string[]) {
    setStarting(episodeIds?.[0] ?? "all");
    setError(null);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/workbench`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ episodeIds, continueUntilBlocked: true }),
      });
      const data = await response.json() as ProjectWorkbench;
      setWorkbench(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setStarting(null);
    }
  }

  async function startRework(item: WorkbenchReworkItem) {
    await startMock([item.episodeId]);
  }

  async function autofixStoryboard() {
    setStoryboardFixing(true);
    setStoryboardFixMessage(null);
    setError(null);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/storyboard-autofix`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!response.ok) throw new Error("自动补分镜失败");
      const result = await response.json() as { repairedEpisodes: number; createdShots: number };
      setStoryboardFixMessage(result.createdShots > 0
        ? `已为 ${result.repairedEpisodes} 集离线补充 ${result.createdShots} 个分镜镜头。`
        : "当前分镜节奏暂时不需要自动补充。");
      await loadWorkbench();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setStoryboardFixing(false);
    }
  }

  useEffect(() => {
    loadWorkbench();
  }, [loadWorkbench]);

  const leadingEpisode = useMemo(() => {
    if (!workbench?.episodes.length) return null;
    return [...workbench.episodes].sort((a, b) => b.director.riskCount - a.director.riskCount)[0];
  }, [workbench]);
  const workbenchEpisodes = workbench?.episodes ?? [];

  if (loading && !workbench) {
    return (
      <div className="flex min-h-[480px] items-center justify-center bg-[--surface]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-sm text-[--text-muted]">正在加载工作台</p>
        </div>
      </div>
    );
  }

  if (error && !workbench) {
    return (
      <main className="min-h-[calc(100vh-3.5rem)] bg-[--surface] p-4 pb-20 lg:p-6">
        <div className="mx-auto flex min-h-[520px] max-w-4xl items-center justify-center">
          <section className="w-full rounded-xl border border-[--border-subtle] bg-white p-8 text-center shadow-[0_20px_60px_rgba(15,23,42,0.08)]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="mt-5 font-display text-2xl font-bold text-[--text-primary]">
              暂时没有找到这个项目
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[--text-secondary]">
              可能是项目编号已变化，或者当前账号没有这个项目的数据。可以回到项目列表重新进入，也可以刷新后再试一次。
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link href={`/${locale}/projects`}>
                <Button>
                  <PackageCheck className="h-4 w-4" />
                  打开项目列表
                </Button>
              </Link>
              <Button variant="outline" onClick={loadWorkbench} disabled={loading}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                重新加载
              </Button>
            </div>
            <p className="mt-5 text-xs text-[--text-muted]">错误信息：{error}</p>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-[calc(100vh-3.5rem)] bg-[--surface] p-4 pb-20 lg:p-6">
      <div className="mx-auto flex max-w-7xl flex-col gap-5">
        <section className="overflow-x-auto rounded-xl border border-[--border-subtle] bg-white px-4 py-3 shadow-[0_1px_2px_rgba(16,24,40,0.03)]">
          <div className="flex min-w-[760px] items-center justify-between gap-2">
            {[
              ["01", "剧本解析", "SCRIPT"],
              ["02", "角色与场景", "ASSETS"],
              ["03", "分镜生成", "STORYBOARD"],
              ["04", "关键帧", "FRAME"],
              ["05", "视频生成", "VIDEO"],
              ["06", "配音与合片", "VOICE"],
              ["07", "质量验收", "FINAL_QA"],
            ].map(([number, label, step], index, items) => {
              const current = workbench?.episodes.some((episode) => ["RUNNING", "RETRYING", "FAILED", "NEEDS_REVIEW"].includes(episode.workflowState[step as EpisodeWorkflowStep]?.status ?? ""));
              const passed = workbenchEpisodes.length > 0 && workbenchEpisodes.every((episode) => ["PASSED", "DONE"].includes(episode.workflowState[step as EpisodeWorkflowStep]?.status ?? ""));
              return (
                <div key={step} className="flex min-w-0 flex-1 items-center gap-2">
                  <div className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-xs font-semibold ${passed ? "bg-emerald-100 text-emerald-700" : current ? "bg-blue-600 text-white shadow-md shadow-blue-200" : "bg-slate-100 text-slate-500"}`}>{passed ? "✓" : number}</div>
                  <div className="min-w-0"><div className={`truncate text-xs font-semibold ${current ? "text-blue-700" : "text-[--text-primary]"}`}>{label}</div><div className="mt-0.5 truncate text-[10px] text-[--text-muted]">{passed ? "已完成" : current ? "处理中" : "待开始"}</div></div>
                  {index < items.length - 1 && <div className="mx-1 h-px flex-1 bg-[--border-subtle]" />}
                </div>
              );
            })}
          </div>
        </section>
        <section className="flex flex-col gap-4 border-b border-[--border-subtle] pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <Clapperboard className="h-5 w-5 text-primary" />
              <Badge variant="outline">离线验证</Badge>
              <Badge variant="secondary">商业生产视角</Badge>
            </div>
            <h2 className="font-display text-2xl font-bold text-[--text-primary]">
              生产工作台
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-[--text-secondary]">
              先用离线流程跑通剧本、资产、分镜、视频、配音和合片，再决定哪些环节值得花钱生成。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={loadWorkbench} disabled={loading || !!starting}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              刷新
            </Button>
            <Button
              onClick={() => startMock()}
              disabled={!workbench?.episodes.length || loading || !!starting}
            >
              {starting === "all" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              全部离线跑通
            </Button>
            <Button
              variant="outline"
              onClick={autofixStoryboard}
              disabled={!workbench?.episodes.length || loading || !!starting || storyboardFixing}
            >
              {storyboardFixing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wrench className="h-4 w-4" />}
              自动补分镜
            </Button>
          </div>
        </section>

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        )}

        {storyboardFixMessage && (
          <div className="rounded-lg border border-[--success]/30 bg-[--success]/5 px-4 py-3 text-sm text-[--success]">
            {storyboardFixMessage}
          </div>
        )}

        {workbench && (
          <>
            <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[--text-muted]">整体验证进度</span>
                  <ShieldCheck className="h-4 w-4 text-primary" />
                </div>
                <p className="mt-3 text-2xl font-bold text-[--text-primary]">
                  {workbench.stats.averageProgressPercent}%
                </p>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-[--surface-hover]">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${workbench.stats.averageProgressPercent}%` }}
                  />
                </div>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[--text-muted]">可交付分集</span>
                  <CheckCircle2 className="h-4 w-4 text-[--success]" />
                </div>
                <p className="mt-3 text-2xl font-bold text-[--text-primary]">
                  {workbench.stats.deliverableEpisodes}/{workbench.stats.totalEpisodes}
                </p>
                <p className="mt-2 text-xs text-[--text-secondary]">已有成片输出路径，可进入人工复核或交付。</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[--text-muted]">镜头风险</span>
                  <AlertTriangle className="h-4 w-4 text-[--warning]" />
                </div>
                <p className="mt-3 text-2xl font-bold text-[--text-primary]">
                  {workbench.stats.reworkItems}
                </p>
                <p className="mt-2 text-xs text-[--text-secondary]">
                  {leadingEpisode ? `风险最多：${leadingEpisode.title}` : "暂无需要处理的镜头风险。"}
                </p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[--text-muted]">预计消耗积分</span>
                  <CircleDollarSign className="h-4 w-4 text-[--success]" />
                </div>
                <p className="mt-3 text-2xl font-bold text-[--text-primary]">
                  {formatCredits(workbench.creditForecast.estimatedUseCredits)}
                </p>
                <p className="mt-2 text-xs text-[--text-secondary]">
                  用积分表达本集制作额度，方便给客户或操作员查看。
                </p>
              </div>
            </section>

            <section className="grid gap-3 lg:grid-cols-[1.2fr_0.8fr]">
              <div className="rounded-lg border border-[--border-subtle] bg-white">
                <div className="border-b border-[--border-subtle] p-4">
                  <div className="flex items-center gap-2">
                    <Film className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-semibold text-[--text-primary]">导演镜头总览</h3>
                  </div>
                  <p className="mt-1 text-xs text-[--text-muted]">
                    用镜头数、视频完成数、对白配音和问题风险判断这集是否能进入商业交付。
                  </p>
                </div>
                <div className="divide-y divide-[--border-subtle]">
                  {workbench.episodes.length === 0 ? (
                    <div className="p-8 text-center text-sm text-[--text-muted]">
                      请先创建或导入分集。
                    </div>
                  ) : (
                    workbench.episodes.map((episode) => (
                      <article key={episode.id} className="p-4">
                        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs text-[--text-muted]">
                                EP.{String(episode.sequence).padStart(2, "0")}
                              </span>
                              <h4 className="truncate text-sm font-semibold text-[--text-primary]">
                                {episode.title}
                              </h4>
                              <Badge variant={deliveryVariant(episode.summary.deliveryStatus)}>
                                {deliveryLabel(episode.summary.deliveryStatus)}
                              </Badge>
                            </div>
                            <p className="mt-2 text-xs leading-5 text-[--text-secondary]">
                              {episode.director.directorAction}
                            </p>
                            <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
                              <span className="rounded-md bg-[--surface] px-2 py-1">镜头 {episode.director.shotCount}</span>
                              <span className="rounded-md bg-[--surface] px-2 py-1">时长 {episode.director.totalSeconds}s</span>
                              <span className="rounded-md bg-[--surface] px-2 py-1">画面 {episode.director.frameReadyCount}/{episode.director.shotCount}</span>
                              <span className="rounded-md bg-[--surface] px-2 py-1">视频 {episode.director.videoReadyCount}/{episode.director.shotCount}</span>
                              <span className="rounded-md bg-[--surface] px-2 py-1">配音 {episode.director.voicedDialogueCount}/{episode.director.dialogueCount}</span>
                            </div>
                            <div className="mt-3 flex gap-1">
                              {(Object.keys(stageLabels) as EpisodeWorkflowStep[]).map((step) => (
                                <span
                                  key={step}
                                  title={`${stageLabels[step]}: ${episode.workflowState[step].status}`}
                                  className={`h-2 flex-1 rounded-full ${stepTone(episode, step)}`}
                                />
                              ))}
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-wrap items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => startMock([episode.id])}
                              disabled={loading || !!starting || episode.summary.deliveryStatus === "DELIVERABLE"}
                            >
                              {starting === episode.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                              离线跑通
                            </Button>
                            <Link href={`/${locale}/project/${projectId}/episodes/${episode.id}/storyboard`}>
                              <Button variant="outline" size="sm">
                                <Eye className="h-4 w-4" />
                                打开导演台
                              </Button>
                            </Link>
                            {episode.finalVideoUrl && (
                              <a
                                href={uploadUrl(episode.finalVideoUrl)}
                                className="inline-flex h-8 items-center justify-center rounded-lg border border-[--border-subtle] px-3 text-[13px] font-medium text-[--text-secondary] hover:bg-[--surface-hover]"
                              >
                                成片
                              </a>
                            )}
                          </div>
                        </div>
                      </article>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-[--border-subtle] bg-white">
                <div className="border-b border-[--border-subtle] p-4">
                  <div className="flex items-center gap-2">
                    <Wrench className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-semibold text-[--text-primary]">问题处理队列</h3>
                    <Badge variant={workbench.reworkQueue.length ? "warning" : "success"}>
                      {workbench.reworkQueue.length}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-[--text-muted]">
                    按阻塞优先级列出最该处理的镜头，避免花钱生成后才发现问题。
                  </p>
                </div>
                <div className="space-y-2 p-4">
                  {workbench.reworkQueue.length === 0 ? (
                    <div className="rounded-lg border border-[--success]/25 bg-[--success]/5 p-3 text-xs text-[--success]">
                      暂无待处理问题，可以继续推进合片或最终质检。
                    </div>
                  ) : (
                    workbench.reworkQueue.slice(0, 8).map((item) => (
                      <div
                        key={item.id}
                        className={`rounded-lg border p-3 ${reworkTone(item)}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <Link href={`/${locale}${item.openUrl}`} className="min-w-0 flex-1 hover:underline">
                            <span className="text-xs font-semibold">
                              {item.episodeTitle}{item.shotSequence ? ` / 镜头 ${item.shotSequence}` : ""}
                            </span>
                          </Link>
                          <Badge variant={item.severity === "BLOCKER" ? "destructive" : "warning"}>
                            {item.severity === "BLOCKER" ? "阻塞" : "提醒"}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs">{item.reason}</p>
                        <p className="mt-1 text-[11px] opacity-80">{item.suggestedFix}</p>
                        <div className="mt-3 flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => startRework(item)}
                            disabled={loading || !!starting}
                          >
                            {starting === item.episodeId ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                            处理本集
                          </Button>
                          <Link
                            href={`/${locale}${item.openUrl}`}
                            className="text-xs font-medium opacity-80 hover:underline"
                          >
                            打开镜头
                          </Link>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>

            <section className="grid gap-3 lg:grid-cols-[0.85fr_1.15fr]">
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <div className="mb-3 flex items-center gap-2">
                  <CircleDollarSign className="h-4 w-4 text-primary" />
                  <h3 className="text-sm font-semibold text-[--text-primary]">积分与交付额度</h3>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-md bg-[--surface] p-3">
                    <p className="text-[11px] text-[--text-muted]">预计消耗积分</p>
                    <p className="mt-1 text-lg font-bold">{formatCredits(workbench.creditForecast.estimatedUseCredits)}</p>
                  </div>
                  <div className="rounded-md bg-[--surface] p-3">
                    <p className="text-[11px] text-[--text-muted]">最低交付额度</p>
                    <p className="mt-1 text-lg font-bold">{formatCredits(workbench.creditForecast.minimumDeliveryCredits)}</p>
                  </div>
                  <div className="rounded-md bg-[--surface] p-3">
                    <p className="text-[11px] text-[--text-muted]">建议交付积分</p>
                    <p className="mt-1 text-lg font-bold text-[--success]">{formatCredits(workbench.creditForecast.suggestedDeliveryCredits)}</p>
                  </div>
                  <div className="rounded-md bg-[--surface] p-3">
                    <p className="text-[11px] text-[--text-muted]">积分安全系数</p>
                    <p className="mt-1 text-lg font-bold">{workbench.creditForecast.safetyPercent}%</p>
                  </div>
                </div>
                <div className="mt-3 space-y-1">
                  <p className="text-[11px] leading-5 text-[--text-muted]">积分用于表达制作额度、调整空间和交付门槛，前台不显示内部核算信息。</p>
                </div>
              </div>

              <div className="rounded-lg border border-[--border-subtle] bg-white">
                <div className="flex flex-col gap-3 border-b border-[--border-subtle] p-4 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <div className="mb-1 flex items-center gap-2">
                      <Database className="h-4 w-4 text-primary" />
                      <h3 className="text-sm font-semibold text-[--text-primary]">资产就绪检查</h3>
                      <Badge variant={workbench.assetReadiness.status === "READY" ? "success" : workbench.assetReadiness.status === "EMPTY" ? "outline" : "warning"}>
                        {workbench.assetReadiness.score}%
                      </Badge>
                    </div>
                    <p className="text-xs text-[--text-muted]">{workbench.assetReadiness.nextAction}</p>
                  </div>
                  <Link href={`/${locale}/project/${projectId}/bible/characters`}>
                    <Button variant="outline" size="sm">
                      <ScanFace className="h-4 w-4" />
                      角色 Bible
                    </Button>
                  </Link>
                  <Link href={`/${locale}/project/${projectId}/bible/scenes`}>
                    <Button variant="outline" size="sm">
                      <MapIcon className="h-4 w-4" />
                      场景/道具 Bible
                    </Button>
                  </Link>
                  <Link href={`/${locale}/project/${projectId}/assets/visual`}>
                    <Button variant="outline" size="sm">
                      <ImageIcon className="h-4 w-4" />
                      视觉资产库
                    </Button>
                  </Link>
                  <Link href={`/${locale}/project/${projectId}/qa/shots`}>
                    <Button variant="outline" size="sm">
                      <Clapperboard className="h-4 w-4" />
                      镜头 QA
                    </Button>
                  </Link>
                  <Link href={`/${locale}/project/${projectId}/delivery`}>
                    <Button variant="outline" size="sm">
                      <PackageCheck className="h-4 w-4" />
                      成片交付
                    </Button>
                  </Link>
                  <Link href={`/${locale}/project/${projectId}/commercial-readiness`}>
                    <Button variant="outline" size="sm">
                      <ShieldCheck className="h-4 w-4" />
                      商业就绪
                    </Button>
                  </Link>
                  <div className="grid grid-cols-3 gap-2 text-center sm:grid-cols-6">
                    <div className="rounded-md bg-[--surface] px-3 py-2">
                      <p className="text-sm font-bold text-[--text-primary]">{workbench.assetReadiness.characterCount}</p>
                      <p className="text-[10px] text-[--text-muted]">角色</p>
                    </div>
                    <div className="rounded-md bg-[--surface] px-3 py-2">
                      <p className="text-sm font-bold text-[--text-primary]">{workbench.assetReadiness.mainCharacterCount}</p>
                      <p className="text-[10px] text-[--text-muted]">主角</p>
                    </div>
                    <div className="rounded-md bg-[--surface] px-3 py-2">
                      <p className="text-sm font-bold text-[--text-primary]">{workbench.assetReadiness.costumeCount}</p>
                      <p className="text-[10px] text-[--text-muted]">服装</p>
                    </div>
                    <div className="rounded-md bg-[--surface] px-3 py-2">
                      <p className="text-sm font-bold text-[--text-primary]">{workbench.assetReadiness.sceneCount}</p>
                      <p className="text-[10px] text-[--text-muted]">场景</p>
                    </div>
                    <div className="rounded-md bg-[--surface] px-3 py-2">
                      <p className="text-sm font-bold text-[--text-primary]">{workbench.assetReadiness.propCount}</p>
                      <p className="text-[10px] text-[--text-muted]">道具</p>
                    </div>
                    <div className="rounded-md bg-[--surface] px-3 py-2">
                      <p className="text-sm font-bold text-[--text-primary]">{workbench.assetReadiness.assignedEpisodeCount}</p>
                      <p className="text-[10px] text-[--text-muted]">绑定集</p>
                    </div>
                  </div>
                </div>
                {(workbench.assetReadiness.blockers.length > 0 || workbench.assetReadiness.warnings.length > 0) && (
                  <div className="grid gap-3 p-4 lg:grid-cols-2">
                    {workbench.assetReadiness.blockers.length > 0 && (
                      <div className="rounded-lg border border-destructive/25 bg-destructive/5 p-3">
                        <h4 className="mb-2 text-xs font-semibold text-destructive">必须先处理</h4>
                        <div className="space-y-1">
                          {workbench.assetReadiness.blockers.map((item, index) => (
                            <p key={index} className="text-xs leading-5 text-destructive">{item}</p>
                          ))}
                        </div>
                      </div>
                    )}
                    {workbench.assetReadiness.warnings.length > 0 && (
                      <div className="rounded-lg border border-[--warning]/25 bg-[--warning]/5 p-3">
                        <h4 className="mb-2 text-xs font-semibold text-[#B45309]">建议补齐</h4>
                        <div className="space-y-1">
                          {workbench.assetReadiness.warnings.map((item, index) => (
                            <p key={index} className="text-xs leading-5 text-[#B45309]">{item}</p>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>

            <section className="rounded-lg border border-[--border-subtle] bg-white">
              <div className="flex flex-col gap-2 border-b border-[--border-subtle] p-4 md:flex-row md:items-center md:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <Timer className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-semibold text-[--text-primary]">流水线明细</h3>
                  </div>
                  <p className="text-xs text-[--text-muted]">每个进度条代表生产和质检关卡。</p>
                </div>
                <Badge variant="secondary">{workbench.episodes.length} 集</Badge>
              </div>
              <div className="grid gap-3 p-4 md:grid-cols-3">
                <div className="rounded-md bg-[--surface] p-3">
                  <p className="text-[11px] text-[--text-muted]">总镜头</p>
                  <p className="mt-1 text-xl font-bold">{workbench.stats.totalShots}</p>
                </div>
                <div className="rounded-md bg-[--surface] p-3">
                  <p className="text-[11px] text-[--text-muted]">预计片长</p>
                  <p className="mt-1 text-xl font-bold">{workbench.stats.totalSeconds}s</p>
                </div>
                <div className="rounded-md bg-[--surface] p-3">
                  <p className="text-[11px] text-[--text-muted]">已出视频镜头</p>
                  <p className="mt-1 text-xl font-bold">{workbench.stats.videoReadyShots}/{workbench.stats.totalShots}</p>
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
