"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ImageIcon,
  Loader2,
  ScanFace,
  Shirt,
  Sparkles,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-fetch";
import { uploadUrl } from "@/lib/utils/upload-url";
import type { ProjectCharacterBible, CharacterBibleCard } from "@/lib/production-bible/character-bible";

function scoreVariant(score: number) {
  if (score >= 85) return "success";
  if (score >= 60) return "warning";
  return "destructive";
}

function yesNo(value: boolean): string {
  return value ? "已锁定" : "待补齐";
}

function CharacterMemoryCard({ character }: { character: CharacterBibleCard }) {
  const blockers = character.issues.filter((issue) => issue.level === "BLOCKER");
  const warnings = character.issues.filter((issue) => issue.level === "WARNING");

  return (
    <article className="rounded-lg border border-[--border-subtle] bg-white">
      <div className="grid gap-4 p-4 lg:grid-cols-[160px_1fr]">
        <div className="aspect-[3/4] overflow-hidden rounded-lg border border-[--border-subtle] bg-[--surface]">
          {character.referenceImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={uploadUrl(character.referenceImage)}
              alt={`${character.name} 标准参考图`}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-[--text-muted]">
              <ImageIcon className="h-7 w-7" />
              <span className="text-xs">缺标准图</span>
            </div>
          )}
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-[--text-primary]">{character.name}</h3>
            <Badge variant={character.scope === "main" ? "default" : "outline"}>
              {character.scope === "main" ? "主角" : "客串"}
            </Badge>
            <Badge variant={scoreVariant(character.consistencyScore)}>
              一致性 {character.consistencyScore}%
            </Badge>
          </div>

          <p className="mt-2 line-clamp-2 text-sm leading-6 text-[--text-secondary]">
            {character.description || "还没有核心描述。"}
          </p>

          <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-md bg-[--surface] p-2">
              <span className="text-[--text-muted]">身高体型</span>
              <p className="mt-1 font-medium">{character.heightCm ? `${character.heightCm}cm` : "未锁定"} / {character.bodyType}</p>
            </div>
            <div className="rounded-md bg-[--surface] p-2">
              <span className="text-[--text-muted]">参考历史</span>
              <p className="mt-1 font-medium">{character.referenceImageHistoryCount} 版</p>
            </div>
            <div className="rounded-md bg-[--surface] p-2">
              <span className="text-[--text-muted]">登场分集</span>
              <p className="mt-1 font-medium">{character.episodes.length} 集</p>
            </div>
          </div>

          <div className="mt-3 grid gap-2 text-xs sm:grid-cols-5">
            {[
              ["标准图", character.lockedAssets.portrait],
              ["全身信息", character.lockedAssets.fullBody],
              ["表情规则", character.lockedAssets.expressionSheet],
              ["姿势规则", character.lockedAssets.poseSheet],
              ["服装版本", character.lockedAssets.costume],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-md border border-[--border-subtle] px-2 py-2">
                <p className="font-medium text-[--text-primary]">{label}</p>
                <p className={value ? "mt-1 text-[--success]" : "mt-1 text-[--warning]"}>
                  {yesNo(Boolean(value))}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-3 rounded-md bg-[--surface] p-3">
            <p className="text-xs font-semibold text-[--text-primary]">下一步</p>
            <p className="mt-1 text-xs leading-5 text-[--text-secondary]">{character.nextAction}</p>
          </div>
        </div>
      </div>

      <div className="grid gap-3 border-t border-[--border-subtle] p-4 lg:grid-cols-3">
        <div>
          <h4 className="mb-2 flex items-center gap-1 text-xs font-semibold text-[--text-primary]">
            <Shirt className="h-3.5 w-3.5" />
            服装版本
          </h4>
          {character.costumes.length === 0 ? (
            <p className="text-xs text-[--text-muted]">还没有服装版本。</p>
          ) : (
            <div className="space-y-2">
              {character.costumes.map((costume) => (
                <div key={costume.id} className="rounded-md bg-[--surface] p-2 text-xs">
                  <p className="font-medium">{costume.name}</p>
                  <p className="mt-1 line-clamp-2 text-[--text-muted]">{costume.description || "暂无描述"}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <h4 className="mb-2 flex items-center gap-1 text-xs font-semibold text-[--text-primary]">
            <Users className="h-3.5 w-3.5" />
            登场与关系
          </h4>
          <div className="space-y-2">
            <p className="text-xs text-[--text-muted]">
              {character.episodes.length
                ? character.episodes.map((episode) => `EP.${episode.sequence} ${episode.title}`).join(" / ")
                : "还没有绑定分集"}
            </p>
            <p className="text-xs text-[--text-muted]">
              {character.relations.length
                ? character.relations.map((relation) => `${relation.targetName}：${relation.relationType}`).join(" / ")
                : "还没有角色关系"}
            </p>
          </div>
        </div>

        <div>
          <h4 className="mb-2 flex items-center gap-1 text-xs font-semibold text-[--text-primary]">
            <AlertTriangle className="h-3.5 w-3.5" />
            质检缺口
          </h4>
          {character.issues.length === 0 ? (
            <p className="text-xs text-[--success]">暂无缺口。</p>
          ) : (
            <div className="space-y-1">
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
        </div>
      </div>
    </article>
  );
}

export default function CharacterBiblePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: projectId } = use(params);
  const locale = useLocale();
  const [bible, setBible] = useState<ProjectCharacterBible | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBible = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/character-bible`);
      if (!response.ok) throw new Error("加载角色 Bible 失败");
      const data = await response.json() as ProjectCharacterBible;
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
          <p className="text-sm text-[--text-muted]">正在加载角色 Bible</p>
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
              <ScanFace className="h-5 w-5 text-primary" />
              <Badge variant="outline">角色记忆库</Badge>
              <Badge variant="secondary">商业一致性</Badge>
            </div>
            <h2 className="font-display text-2xl font-bold text-[--text-primary]">角色 Bible</h2>
            <p className="mt-1 max-w-2xl text-sm text-[--text-secondary]">
              锁定角色标准图、全身信息、表情、姿势、服装和登场关系，减少跨镜头漂移。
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
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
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
                <p className="text-xs text-[--text-muted]">角色总数</p>
                <p className="mt-2 text-2xl font-bold">{bible.summary.totalCharacters}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">主角</p>
                <p className="mt-2 text-2xl font-bold">{bible.summary.mainCharacters}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">已锁定</p>
                <p className="mt-2 text-2xl font-bold text-[--success]">{bible.summary.lockedCharacters}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">平均一致性</p>
                <p className="mt-2 text-2xl font-bold">{bible.summary.averageConsistencyScore}%</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">阻塞/提醒</p>
                <p className="mt-2 text-2xl font-bold">{bible.summary.blockers}/{bible.summary.warnings}</p>
              </div>
            </section>

            <section className="rounded-lg border border-[--border-subtle] bg-white p-4">
              <div className="flex items-start gap-3">
                {bible.summary.blockers > 0 ? (
                  <AlertTriangle className="mt-0.5 h-5 w-5 text-destructive" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 text-[--success]" />
                )}
                <div>
                  <h3 className="text-sm font-semibold text-[--text-primary]">下一步建议</h3>
                  <p className="mt-1 text-sm text-[--text-secondary]">{bible.summary.nextAction}</p>
                </div>
              </div>
            </section>

            {bible.characters.length === 0 ? (
              <section className="rounded-lg border border-dashed border-[--border-subtle] bg-white p-10 text-center">
                <p className="text-sm text-[--text-muted]">还没有角色。先导入剧本或在角色管理中创建角色。</p>
              </section>
            ) : (
              <section className="space-y-4">
                {bible.characters.map((character) => (
                  <CharacterMemoryCard key={character.id} character={character} />
                ))}
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
