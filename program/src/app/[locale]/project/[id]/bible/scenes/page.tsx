"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import {
  AlertTriangle,
  ArrowLeft,
  Box,
  CheckCircle2,
  Layers,
  Lightbulb,
  Loader2,
  MapIcon,
  Palette,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-fetch";
import type { ProjectScenePropBible, PropBibleCard, SceneBibleCard } from "@/lib/production-bible/scene-prop-bible";

function scoreVariant(score: number) {
  if (score >= 80) return "success";
  if (score >= 60) return "warning";
  return "destructive";
}

function lockLabel(value: boolean): string {
  return value ? "已锁定" : "待补齐";
}

function SceneCard({ scene }: { scene: SceneBibleCard }) {
  const blockers = scene.issues.filter((issue) => issue.level === "BLOCKER");
  const warnings = scene.issues.filter((issue) => issue.level === "WARNING");

  return (
    <article className="rounded-lg border border-[--border-subtle] bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-[--text-primary]">{scene.title}</h3>
            <Badge variant={scoreVariant(scene.consistencyScore)}>一致性 {scene.consistencyScore}%</Badge>
            {scene.episode && <Badge variant="outline">EP.{scene.episode.sequence}</Badge>}
          </div>
          <p className="mt-2 line-clamp-2 text-sm leading-6 text-[--text-secondary]">
            {scene.description || "还没有固定空间布局描述。"}
          </p>
        </div>
        {scene.issues.length === 0 ? (
          <CheckCircle2 className="h-5 w-5 text-[--success]" />
        ) : (
          <AlertTriangle className="h-5 w-5 text-[--warning]" />
        )}
      </div>

      <div className="mt-4 grid gap-2 text-xs sm:grid-cols-5">
        {[
          ["空间布局", scene.lockedAssets.layout],
          ["固定光线", scene.lockedAssets.lighting],
          ["主色板", scene.lockedAssets.palette],
          ["道具绑定", scene.lockedAssets.props],
          ["分镜引用", scene.lockedAssets.shotUsage],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-md border border-[--border-subtle] px-2 py-2">
            <p className="font-medium text-[--text-primary]">{label}</p>
            <p className={value ? "mt-1 text-[--success]" : "mt-1 text-[--warning]"}>
              {lockLabel(Boolean(value))}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-3 text-xs lg:grid-cols-3">
        <div className="rounded-md bg-[--surface] p-3">
          <p className="flex items-center gap-1 font-semibold text-[--text-primary]">
            <Lightbulb className="h-3.5 w-3.5" />
            光线
          </p>
          <p className="mt-1 line-clamp-2 text-[--text-secondary]">{scene.lighting || "待补固定光源、时间段或氛围。"}</p>
        </div>
        <div className="rounded-md bg-[--surface] p-3">
          <p className="flex items-center gap-1 font-semibold text-[--text-primary]">
            <Palette className="h-3.5 w-3.5" />
            色板
          </p>
          <p className="mt-1 line-clamp-2 text-[--text-secondary]">{scene.colorPalette || "待补主色、辅色和禁用色。"}</p>
        </div>
        <div className="rounded-md bg-[--surface] p-3">
          <p className="flex items-center gap-1 font-semibold text-[--text-primary]">
            <Layers className="h-3.5 w-3.5" />
            使用
          </p>
          <p className="mt-1 text-[--text-secondary]">{scene.shotCount} 个镜头 / {scene.linkedProps.length} 个道具</p>
        </div>
      </div>

      <div className="mt-4 rounded-md bg-[--surface] p-3">
        <p className="text-xs font-semibold text-[--text-primary]">下一步</p>
        <p className="mt-1 text-xs leading-5 text-[--text-secondary]">{scene.nextAction}</p>
      </div>

      {scene.issues.length > 0 && (
        <div className="mt-3 space-y-1">
          {[...blockers, ...warnings].slice(0, 4).map((issue) => (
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

function PropCard({ prop }: { prop: PropBibleCard }) {
  return (
    <article className="rounded-lg border border-[--border-subtle] bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-[--text-primary]">{prop.name}</h3>
            <Badge variant={prop.locked ? "success" : "warning"}>{prop.locked ? "可复用" : "待补齐"}</Badge>
            {prop.frequency > 0 && <Badge variant="outline">出现 {prop.frequency} 次</Badge>}
          </div>
          <p className="mt-2 line-clamp-2 text-xs leading-5 text-[--text-secondary]">
            {prop.visualHint || prop.description || "还没有固定造型、材质和尺寸。"}
          </p>
        </div>
        <Box className="h-5 w-5 text-primary" />
      </div>
      <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
        <div className="rounded-md bg-[--surface] p-2">
          <p className="font-medium text-[--text-primary]">绑定角色</p>
          <p className="mt-1 line-clamp-1 text-[--text-muted]">
            {prop.linkedCharacters.length ? prop.linkedCharacters.join(" / ") : "待绑定"}
          </p>
        </div>
        <div className="rounded-md bg-[--surface] p-2">
          <p className="font-medium text-[--text-primary]">绑定场景</p>
          <p className="mt-1 line-clamp-1 text-[--text-muted]">
            {prop.linkedScenes.length ? prop.linkedScenes.join(" / ") : "待绑定"}
          </p>
        </div>
      </div>
      <p className="mt-3 text-xs leading-5 text-[--text-secondary]">{prop.nextAction}</p>
    </article>
  );
}

export default function ScenePropBiblePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: projectId } = use(params);
  const locale = useLocale();
  const [bible, setBible] = useState<ProjectScenePropBible | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBible = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/scene-prop-bible`);
      if (!response.ok) throw new Error("加载场景/道具 Bible 失败");
      const data = await response.json() as ProjectScenePropBible;
      setBible(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadBible();
  }, [loadBible]);

  if (loading && !bible) {
    return (
      <div className="flex min-h-[480px] items-center justify-center bg-[--surface]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-sm text-[--text-muted]">正在加载场景/道具 Bible</p>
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
              <MapIcon className="h-5 w-5 text-primary" />
              <Badge variant="outline">场景资产库</Badge>
              <Badge variant="secondary">零成本质检</Badge>
            </div>
            <h2 className="font-display text-2xl font-bold text-[--text-primary]">场景/道具 Bible</h2>
            <p className="mt-1 max-w-2xl text-sm text-[--text-secondary]">
              固定空间布局、光线、色板、道具和分镜引用，避免付费生成后出现地点漂移、关键物件丢失和风格跳变。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/${locale}/project/${projectId}/workbench`}>
              <Button variant="outline">
                <ArrowLeft className="h-4 w-4" />
                返回工作台
              </Button>
            </Link>
            <Button onClick={loadBible} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              刷新质检
            </Button>
          </div>
        </section>

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        )}

        {bible && (
          <>
            <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">固定场景</p>
                <p className="mt-2 text-2xl font-bold">{bible.summary.sceneCount}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">道具资产</p>
                <p className="mt-2 text-2xl font-bold">{bible.summary.propCount}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">已锁场景</p>
                <p className="mt-2 text-2xl font-bold text-[--success]">{bible.summary.lockedScenes}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">平均一致性</p>
                <p className="mt-2 text-2xl font-bold">{bible.summary.averageSceneScore}%</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">待处理</p>
                <p className="mt-2 text-2xl font-bold text-[--warning]">
                  {bible.summary.blockers + bible.summary.warnings}
                </p>
              </div>
            </section>

            <section className="rounded-lg border border-[--border-subtle] bg-white p-4">
              <div className="flex items-start gap-3">
                <Sparkles className="mt-0.5 h-5 w-5 text-primary" />
                <div>
                  <h3 className="text-sm font-semibold text-[--text-primary]">生产建议</h3>
                  <p className="mt-1 text-sm leading-6 text-[--text-secondary]">{bible.summary.nextAction}</p>
                </div>
              </div>
            </section>

            <section className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(360px,1fr)]">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[--text-primary]">场景书</h3>
                  <Badge variant="secondary">{bible.scenes.length} 个</Badge>
                </div>
                {bible.scenes.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[--border-subtle] bg-white p-8 text-center">
                    <MapIcon className="mx-auto h-8 w-8 text-[--text-muted]" />
                    <p className="mt-3 text-sm font-medium text-[--text-primary]">还没有固定场景</p>
                    <p className="mt-1 text-xs text-[--text-muted]">先导入剧本或生成分镜，系统会把高频地点沉淀成场景资产。</p>
                  </div>
                ) : (
                  bible.scenes.map((scene) => <SceneCard key={scene.id} scene={scene} />)
                )}
              </div>

              <div className="space-y-5">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-[--text-primary]">道具书</h3>
                    <Badge variant="secondary">{bible.props.length} 个</Badge>
                  </div>
                  {bible.props.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-[--border-subtle] bg-white p-6 text-center">
                      <Box className="mx-auto h-7 w-7 text-[--text-muted]" />
                      <p className="mt-2 text-sm font-medium text-[--text-primary]">还没有道具资产</p>
                      <p className="mt-1 text-xs text-[--text-muted]">导入真实剧本后，可复用物件会进入这里。</p>
                    </div>
                  ) : (
                    bible.props.map((prop) => <PropCard key={prop.id} prop={prop} />)
                  )}
                </div>

                <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <Palette className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-semibold text-[--text-primary]">风格规则</h3>
                  </div>
                  {bible.styleRules.length === 0 && bible.qaWarnings.length === 0 ? (
                    <p className="text-xs text-[--text-muted]">还没有固定风格规则。</p>
                  ) : (
                    <div className="space-y-2">
                      {bible.styleRules.map((rule) => (
                        <p key={rule.id} className="rounded-md bg-[--surface] p-2 text-xs leading-5 text-[--text-secondary]">
                          {rule.description}
                        </p>
                      ))}
                      {bible.qaWarnings.map((warning, index) => (
                        <p key={`warning-${index}`} className="rounded-md bg-[--warning]/5 p-2 text-xs leading-5 text-[#B45309]">
                          {warning}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
