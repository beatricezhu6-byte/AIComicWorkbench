"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileArchive,
  Film,
  Loader2,
  PackageCheck,
  ReceiptText,
  RefreshCw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-fetch";
import { formatCredits } from "@/lib/billing/credits";
import { uploadUrl } from "@/lib/utils/upload-url";
import type { DeliveryEpisodeCard, DeliveryPackageManifest } from "@/lib/delivery/project-delivery";

function statusText(status: DeliveryEpisodeCard["deliveryStatus"]): string {
  const labels: Record<DeliveryEpisodeCard["deliveryStatus"], string> = {
    READY_TO_START: "待开始",
    WAITING_ON_QUEUE: "排队中",
    IN_PROGRESS: "制作中",
    NEEDS_REVIEW: "需复核",
    BLOCKED: "有阻塞",
    DELIVERABLE: "可交付",
  };
  return labels[status] || status;
}

function statusVariant(status: DeliveryEpisodeCard["deliveryStatus"]) {
  if (status === "DELIVERABLE") return "success";
  if (status === "BLOCKED") return "destructive";
  if (status === "NEEDS_REVIEW") return "warning";
  return "secondary";
}

function EpisodeDeliveryRow({ episode }: { episode: DeliveryEpisodeCard }) {
  return (
    <article className="rounded-lg border border-[--border-subtle] bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-[--text-primary]">EP.{episode.sequence} {episode.title}</h3>
            <Badge variant={statusVariant(episode.deliveryStatus)}>{statusText(episode.deliveryStatus)}</Badge>
            <Badge variant="outline">{episode.progressPercent}%</Badge>
          </div>
          <p className="mt-2 text-xs leading-5 text-[--text-secondary]">{episode.nextAction}</p>
        </div>
        {episode.finalVideoUrl ? (
          <a href={uploadUrl(episode.finalVideoUrl)} target="_blank" rel="noreferrer">
            <Button variant="outline" size="sm">
              <Film className="h-4 w-4" />
              查看成片
            </Button>
          </a>
        ) : (
          <Badge variant="warning">缺成片</Badge>
        )}
      </div>
      <div className="mt-4 grid gap-2 text-center text-xs sm:grid-cols-6">
        <div className="rounded-md bg-[--surface] px-3 py-2">
          <p className="font-bold text-[--text-primary]">{episode.shotCount}</p>
          <p className="text-[--text-muted]">镜头</p>
        </div>
        <div className="rounded-md bg-[--surface] px-3 py-2">
          <p className="font-bold text-[--text-primary]">{episode.totalSeconds}s</p>
          <p className="text-[--text-muted]">时长</p>
        </div>
        <div className="rounded-md bg-[--surface] px-3 py-2">
          <p className="font-bold text-[--text-primary]">{episode.videoReadyCount}/{episode.shotCount}</p>
          <p className="text-[--text-muted]">视频</p>
        </div>
        <div className="rounded-md bg-[--surface] px-3 py-2">
          <p className="font-bold text-[--text-primary]">{episode.readyAssetCount}/{episode.assetCount}</p>
          <p className="text-[--text-muted]">素材</p>
        </div>
        <div className="rounded-md bg-[--surface] px-3 py-2">
          <p className="font-bold text-[--text-primary]">{episode.voicedDialogueCount}/{episode.dialogueCount}</p>
          <p className="text-[--text-muted]">配音</p>
        </div>
        <div className="rounded-md bg-[--surface] px-3 py-2">
          <p className={episode.blockers > 0 ? "font-bold text-destructive" : "font-bold text-[--success]"}>
            {episode.blockers}/{episode.warnings}
          </p>
          <p className="text-[--text-muted]">阻塞/提醒</p>
        </div>
      </div>
    </article>
  );
}

export default function DeliveryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: projectId } = use(params);
  const locale = useLocale();
  const [manifest, setManifest] = useState<DeliveryPackageManifest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDelivery = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/delivery`);
      if (!response.ok) throw new Error("加载交付包失败");
      const data = await response.json() as DeliveryPackageManifest;
      setManifest(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadDelivery();
  }, [loadDelivery]);

  if (loading && !manifest) {
    return (
      <div className="flex min-h-[480px] items-center justify-center bg-[--surface]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-sm text-[--text-muted]">正在加载交付工作台</p>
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
              <PackageCheck className="h-5 w-5 text-primary" />
              <Badge variant="outline">客户交付</Badge>
              <Badge variant={manifest?.summary.exportReady ? "success" : "warning"}>
                {manifest?.summary.exportReady ? "可导出" : "制作中"}
              </Badge>
            </div>
            <h2 className="font-display text-2xl font-bold text-[--text-primary]">成片交付页</h2>
            <p className="mt-1 max-w-2xl text-sm text-[--text-secondary]">
              汇总成片、素材、配音、问题清单和积分交付额度，方便你判断项目是否能对客户交付。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/${locale}/project/${projectId}/workbench`}>
              <Button variant="outline">
                <ArrowLeft className="h-4 w-4" />
                返回工作台
              </Button>
            </Link>
            <Button variant="outline" onClick={loadDelivery} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              刷新
            </Button>
            <a href={`/api/projects/${projectId}/delivery/export`}>
              <Button>
                <Download className="h-4 w-4" />
                导出交付包
              </Button>
            </a>
          </div>
        </section>

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        )}

        {manifest && (
          <>
            <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">可交付分集</p>
                <p className="mt-2 text-2xl font-bold">{manifest.summary.deliverableEpisodes}/{manifest.summary.totalEpisodes}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">镜头视频</p>
                <p className="mt-2 text-2xl font-bold">{manifest.summary.readyVideos}/{manifest.summary.totalShots}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">素材文件</p>
                <p className="mt-2 text-2xl font-bold">{manifest.summary.readyAssets}/{manifest.summary.totalAssets}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">建议交付积分</p>
                <p className="mt-2 text-2xl font-bold text-[--success]">{formatCredits(manifest.credits.suggestedDeliveryCredits)}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">预计消耗积分</p>
                <p className="mt-2 text-2xl font-bold">{formatCredits(manifest.credits.estimatedUseCredits)}</p>
              </div>
            </section>

            <section className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(360px,0.8fr)]">
              <div className="space-y-3">
                <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                  <div className="flex items-start gap-3">
                    {manifest.summary.exportReady ? (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 text-[--success]" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-5 w-5 text-[--warning]" />
                    )}
                    <div>
                      <h3 className="text-sm font-semibold text-[--text-primary]">交付判断</h3>
                      <p className="mt-1 text-sm leading-6 text-[--text-secondary]">{manifest.summary.nextAction}</p>
                    </div>
                  </div>
                </div>
                {manifest.episodes.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[--border-subtle] bg-white p-10 text-center">
                    <FileArchive className="mx-auto h-8 w-8 text-[--text-muted]" />
                    <p className="mt-3 text-sm font-medium text-[--text-primary]">还没有可交付分集</p>
                    <p className="mt-1 text-xs text-[--text-muted]">先导入剧本并生成分集。</p>
                  </div>
                ) : (
                  manifest.episodes.map((episode) => <EpisodeDeliveryRow key={episode.id} episode={episode} />)
                )}
              </div>

              <aside className="space-y-5">
                <section className="rounded-lg border border-[--border-subtle] bg-white p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <ReceiptText className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-semibold text-[--text-primary]">积分摘要</h3>
                  </div>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between"><span className="text-[--text-muted]">预计消耗</span><strong>{formatCredits(manifest.credits.estimatedUseCredits)}</strong></div>
                    <div className="flex justify-between"><span className="text-[--text-muted]">最低交付额度</span><strong>{formatCredits(manifest.credits.minimumDeliveryCredits)}</strong></div>
                    <div className="flex justify-between"><span className="text-[--text-muted]">建议交付额度</span><strong className="text-[--success]">{formatCredits(manifest.credits.suggestedDeliveryCredits)}</strong></div>
                    <div className="flex justify-between"><span className="text-[--text-muted]">积分安全系数</span><strong>{manifest.credits.safetyPercent}%</strong></div>
                  </div>
                  <p className="mt-3 text-xs leading-5 text-[--text-muted]">交付包使用积分摘要，便于客户确认制作额度。</p>
                </section>

                <section className="rounded-lg border border-[--border-subtle] bg-white p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <PackageCheck className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-semibold text-[--text-primary]">交付检查</h3>
                  </div>
                  <div className="space-y-2">
                    {manifest.checklist.map((item) => (
                      <div key={item.id} className="rounded-md bg-[--surface] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-[--text-primary]">{item.label}</p>
                          <Badge variant={item.passed ? "success" : "warning"}>{item.passed ? "通过" : "待处理"}</Badge>
                        </div>
                        <p className="mt-1 text-xs text-[--text-muted]">{item.detail}</p>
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
