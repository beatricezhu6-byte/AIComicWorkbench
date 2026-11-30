"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clapperboard,
  Clock3,
  Loader2,
  RefreshCw,
  Sparkles,
  Wand2,
  Volume2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-fetch";
import type { ProjectShotQa, ShotQaCard } from "@/lib/production-bible/shot-qa";

function scoreVariant(score: number) {
  if (score >= 85) return "success";
  if (score >= 60) return "warning";
  return "destructive";
}

function statusText(value: boolean): string {
  return value ? "通过" : "待补";
}

function ShotCard({
  shot,
  onRepair,
  repairing,
}: {
  shot: ShotQaCard;
  onRepair: (shotId: string) => void;
  repairing: boolean;
}) {
  const blockers = shot.issues.filter((issue) => issue.level === "BLOCKER");
  const warnings = shot.issues.filter((issue) => issue.level === "WARNING");

  return (
    <article className="rounded-lg border border-[--border-subtle] bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-[--text-primary]">镜头 {shot.sequence}</h3>
            <Badge variant={scoreVariant(shot.readinessScore)}>就绪 {shot.readinessScore}%</Badge>
            <Badge variant="outline">{shot.episodeTitle}</Badge>
            <Badge variant={shot.sceneTitle === "未绑定场景" ? "warning" : "secondary"}>{shot.sceneTitle}</Badge>
          </div>
          <p className="mt-2 line-clamp-2 text-sm leading-6 text-[--text-secondary]">
            {shot.prompt || "还没有镜头画面提示。"}
          </p>
        </div>
        {shot.issues.some((issue) => issue.level === "BLOCKER") ? (
          <AlertTriangle className="h-5 w-5 text-destructive" />
        ) : (
          <CheckCircle2 className="h-5 w-5 text-[--success]" />
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onRepair(shot.id)}
          disabled={repairing || shot.issues.length === 0}
        >
          {repairing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
          离线修复此镜头
        </Button>
      </div>

      <div className="mt-4 grid gap-2 text-xs sm:grid-cols-4 lg:grid-cols-8">
        {[
          ["脚本", shot.lockedChecks.script],
          ["动作", shot.lockedChecks.motion],
          ["镜头", shot.lockedChecks.camera],
          ["场景", shot.lockedChecks.scene],
          ["构图", shot.lockedChecks.composition],
          ["焦点", shot.lockedChecks.focalPoint],
          ["声音", shot.lockedChecks.audioIntent],
          ["时长", shot.lockedChecks.duration],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-md border border-[--border-subtle] px-2 py-2">
            <p className="font-medium text-[--text-primary]">{label}</p>
            <p className={value ? "mt-1 text-[--success]" : "mt-1 text-[--warning]"}>
              {statusText(Boolean(value))}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-3 text-xs lg:grid-cols-3">
        <div className="rounded-md bg-[--surface] p-3">
          <p className="flex items-center gap-1 font-semibold text-[--text-primary]">
            <Camera className="h-3.5 w-3.5" />
            镜头设计
          </p>
          <p className="mt-1 line-clamp-2 text-[--text-secondary]">
            {shot.cameraDirection || "待补镜头运动"} / {shot.compositionGuide || "待补构图"} / {shot.focalPoint || "待补焦点"}
          </p>
        </div>
        <div className="rounded-md bg-[--surface] p-3">
          <p className="flex items-center gap-1 font-semibold text-[--text-primary]">
            <Clapperboard className="h-3.5 w-3.5" />
            动作调度
          </p>
          <p className="mt-1 line-clamp-2 text-[--text-secondary]">{shot.motionScript || "待补人物动作、场面调度或镜头节奏。"}</p>
        </div>
        <div className="rounded-md bg-[--surface] p-3">
          <p className="flex items-center gap-1 font-semibold text-[--text-primary]">
            <Volume2 className="h-3.5 w-3.5" />
            声音和时长
          </p>
          <p className="mt-1 text-[--text-secondary]">{shot.dialogueCount} 句对白 / {shot.duration} 秒</p>
        </div>
      </div>

      <div className="mt-4 rounded-md bg-[--surface] p-3">
        <p className="text-xs font-semibold text-[--text-primary]">下一步</p>
        <p className="mt-1 text-xs leading-5 text-[--text-secondary]">{shot.nextAction}</p>
      </div>

      {shot.issues.length > 0 && (
        <div className="mt-3 grid gap-2 lg:grid-cols-2">
          {[...blockers, ...warnings].slice(0, 6).map((issue) => (
            <p
              key={`${issue.level}:${issue.message}`}
              className={issue.level === "BLOCKER" ? "text-xs text-destructive" : "text-xs text-[#B45309]"}
            >
              {issue.message}
            </p>
          ))}
        </div>
      )}
    </article>
  );
}

export default function ShotQaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: projectId } = use(params);
  const locale = useLocale();
  const [qa, setQa] = useState<ProjectShotQa | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [repairing, setRepairing] = useState<string | null>(null);
  const [repairMessage, setRepairMessage] = useState<string | null>(null);

  const loadQa = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/shot-qa`);
      if (!response.ok) throw new Error("加载镜头质检失败");
      const data = await response.json() as ProjectShotQa;
      setQa(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadQa();
  }, [loadQa]);

  const repairShots = useCallback(async (shotId?: string) => {
    setRepairing(shotId || "all");
    setError(null);
    setRepairMessage(null);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/shot-qa/repair`, {
        method: "POST",
        body: JSON.stringify(shotId ? { shotId } : {}),
      });
      if (!response.ok) throw new Error("离线修复失败");
      const data = await response.json() as { repairedCount: number; qa: ProjectShotQa };
      setQa(data.qa);
      setRepairMessage(data.repairedCount > 0
        ? `已离线修复 ${data.repairedCount} 个镜头，未覆盖已有内容。`
        : "没有发现需要自动补齐的镜头。");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRepairing(null);
    }
  }, [projectId]);

  if (loading && !qa) {
    return (
      <div className="flex min-h-[480px] items-center justify-center bg-[--surface]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-sm text-[--text-muted]">正在加载镜头质检台</p>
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
              <Clapperboard className="h-5 w-5 text-primary" />
              <Badge variant="outline">镜头质检</Badge>
              <Badge variant="secondary">付费前检查</Badge>
            </div>
            <h2 className="font-display text-2xl font-bold text-[--text-primary]">镜头 QA 工作台</h2>
            <p className="mt-1 max-w-2xl text-sm text-[--text-secondary]">
              按镜头检查脚本、动作、镜头运动、场景绑定、构图焦点、声音和时长，把问题拦在真实视频生成之前。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/${locale}/project/${projectId}/workbench`}>
              <Button variant="outline">
                <ArrowLeft className="h-4 w-4" />
                返回工作台
              </Button>
            </Link>
            <Button onClick={loadQa} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              刷新质检
            </Button>
            <Button onClick={() => repairShots()} disabled={Boolean(repairing) || loading || !qa?.shots.length}>
              {repairing === "all" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
              一键离线修复
            </Button>
          </div>
        </section>

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        )}

        {repairMessage && (
          <div className="rounded-lg border border-[--success]/30 bg-[--success]/5 px-4 py-3 text-sm text-[--success]">
            {repairMessage}
          </div>
        )}

        {qa && (
          <>
            <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">镜头总数</p>
                <p className="mt-2 text-2xl font-bold">{qa.summary.totalShots}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">已就绪</p>
                <p className="mt-2 text-2xl font-bold text-[--success]">{qa.summary.readyShots}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">平均就绪度</p>
                <p className="mt-2 text-2xl font-bold">{qa.summary.averageReadinessScore}%</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">阻塞项</p>
                <p className="mt-2 text-2xl font-bold text-destructive">{qa.summary.blockers}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">提醒项</p>
                <p className="mt-2 text-2xl font-bold text-[--warning]">{qa.summary.warnings}</p>
              </div>
            </section>

            <section className="rounded-lg border border-[--border-subtle] bg-white p-4">
              <div className="flex items-start gap-3">
                <Sparkles className="mt-0.5 h-5 w-5 text-primary" />
                <div>
                  <h3 className="text-sm font-semibold text-[--text-primary]">生产建议</h3>
                  <p className="mt-1 text-sm leading-6 text-[--text-secondary]">{qa.summary.nextAction}</p>
                </div>
              </div>
            </section>

            {qa.shots.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[--border-subtle] bg-white p-10 text-center">
                <Clock3 className="mx-auto h-8 w-8 text-[--text-muted]" />
                <p className="mt-3 text-sm font-medium text-[--text-primary]">还没有镜头</p>
                <p className="mt-1 text-xs text-[--text-muted]">先生成分镜，再进入镜头 QA 工作台。</p>
              </div>
            ) : (
              <section className="space-y-3">
                {qa.shots.map((shot) => (
                  <ShotCard
                    key={shot.id}
                    shot={shot}
                    onRepair={repairShots}
                    repairing={repairing === shot.id}
                  />
                ))}
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
