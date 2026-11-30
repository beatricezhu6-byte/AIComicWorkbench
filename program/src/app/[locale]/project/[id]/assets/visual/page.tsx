"use client";

import { use, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ImageIcon,
  Loader2,
  RefreshCw,
  Sparkles,
  Wand2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-fetch";
import { uploadUrl } from "@/lib/utils/upload-url";
import type { VisualAssetLibrary, VisualAssetOwnerType, VisualAssetSlot } from "@/lib/visual-assets/library";

const ownerLabels: Record<VisualAssetOwnerType, string> = {
  character: "角色",
  scene: "场景",
  prop: "道具",
};

function ownerVariant(type: VisualAssetOwnerType) {
  if (type === "character") return "default";
  if (type === "scene") return "secondary";
  return "outline";
}

function SlotCard({
  slot,
  onGenerate,
  generating,
}: {
  slot: VisualAssetSlot;
  onGenerate: (slotId: string) => void;
  generating: boolean;
}) {
  return (
    <article className="rounded-lg border border-[--border-subtle] bg-white">
      <div className="aspect-video overflow-hidden rounded-t-lg bg-[--surface]">
        {slot.filePath ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={uploadUrl(slot.filePath)} alt={`${slot.ownerName} ${slot.label}`} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-[--text-muted]">
            <ImageIcon className="h-7 w-7" />
            <span className="text-xs">缺标准图</span>
          </div>
        )}
      </div>
      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={ownerVariant(slot.ownerType)}>{ownerLabels[slot.ownerType]}</Badge>
              <Badge variant={slot.status === "READY" ? "success" : slot.blocker ? "destructive" : "warning"}>
                {slot.status === "READY" ? "已就绪" : slot.blocker ? "关键缺口" : "待补齐"}
              </Badge>
            </div>
            <h3 className="mt-2 text-sm font-semibold text-[--text-primary]">{slot.ownerName}</h3>
            <p className="mt-1 text-xs font-medium text-[--text-secondary]">{slot.label}</p>
          </div>
          {slot.status === "READY" ? (
            <CheckCircle2 className="h-5 w-5 text-[--success]" />
          ) : (
            <AlertTriangle className="h-5 w-5 text-[--warning]" />
          )}
        </div>
        <p className="mt-2 min-h-10 text-xs leading-5 text-[--text-muted]">{slot.description}</p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <p className="line-clamp-2 text-xs leading-5 text-[--text-secondary]">{slot.nextAction}</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onGenerate(slot.id)}
            disabled={generating || slot.status === "READY"}
          >
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
            生成
          </Button>
        </div>
      </div>
    </article>
  );
}

export default function VisualAssetsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: projectId } = use(params);
  const locale = useLocale();
  const [library, setLibrary] = useState<VisualAssetLibrary | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/visual-assets`);
      if (!response.ok) throw new Error("加载视觉资产库失败");
      const data = await response.json() as VisualAssetLibrary;
      setLibrary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  const generateMock = useCallback(async (slotId?: string) => {
    setGenerating(slotId || "all");
    setError(null);
    setMessage(null);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/visual-assets`, {
        method: "POST",
        body: JSON.stringify(slotId ? { slotId } : {}),
      });
      if (!response.ok) throw new Error("生成 Mock 标准图失败");
      const data = await response.json() as VisualAssetLibrary;
      setLibrary(data);
      setMessage(slotId ? "已生成此标准图。" : "已批量生成缺失的 Mock 标准图。");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setGenerating(null);
    }
  }, [projectId]);

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary]);

  const grouped = useMemo(() => {
    const groups = new Map<string, VisualAssetSlot[]>();
    for (const slot of library?.slots || []) {
      const key = `${slot.ownerType}:${slot.ownerId}:${slot.ownerName}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(slot);
    }
    return Array.from(groups.entries()).map(([key, slots]) => {
      const [ownerType, ownerId, ownerName] = key.split(":");
      return { ownerType: ownerType as VisualAssetOwnerType, ownerId, ownerName, slots };
    });
  }, [library]);

  if (loading && !library) {
    return (
      <div className="flex min-h-[480px] items-center justify-center bg-[--surface]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-sm text-[--text-muted]">正在加载视觉资产库</p>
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
              <ImageIcon className="h-5 w-5 text-primary" />
              <Badge variant="outline">视觉资产库</Badge>
              <Badge variant={library?.summary.blockerSlots ? "warning" : "success"}>
                {library?.summary.readinessScore ?? 0}%
              </Badge>
            </div>
            <h2 className="font-display text-2xl font-bold text-[--text-primary]">标准图资产位</h2>
            <p className="mt-1 max-w-2xl text-sm text-[--text-secondary]">
              锁定角色、场景和道具的标准图，先用 Mock 图跑通流程，后续再替换成真实图片模型输出。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/${locale}/project/${projectId}/workbench`}>
              <Button variant="outline">
                <ArrowLeft className="h-4 w-4" />
                返回工作台
              </Button>
            </Link>
            <Button variant="outline" onClick={loadLibrary} disabled={loading || Boolean(generating)}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              刷新
            </Button>
            <Button onClick={() => generateMock()} disabled={Boolean(generating) || !library?.summary.missingSlots}>
              {generating === "all" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              生成全部 Mock 标准图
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

        {library && (
          <>
            <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">标准图位</p>
                <p className="mt-2 text-2xl font-bold">{library.summary.readySlots}/{library.summary.totalSlots}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">缺失图位</p>
                <p className="mt-2 text-2xl font-bold text-[--warning]">{library.summary.missingSlots}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">关键缺口</p>
                <p className="mt-2 text-2xl font-bold text-destructive">{library.summary.blockerSlots}</p>
              </div>
              <div className="rounded-lg border border-[--border-subtle] bg-white p-4">
                <p className="text-xs text-[--text-muted]">就绪度</p>
                <p className="mt-2 text-2xl font-bold">{library.summary.readinessScore}%</p>
              </div>
            </section>

            <section className="rounded-lg border border-[--border-subtle] bg-white p-4">
              <p className="text-sm font-semibold text-[--text-primary]">下一步</p>
              <p className="mt-1 text-sm leading-6 text-[--text-secondary]">{library.summary.nextAction}</p>
            </section>

            {grouped.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[--border-subtle] bg-white p-10 text-center">
                <ImageIcon className="mx-auto h-8 w-8 text-[--text-muted]" />
                <p className="mt-3 text-sm font-medium text-[--text-primary]">还没有资产对象</p>
                <p className="mt-1 text-xs text-[--text-muted]">先导入剧本并建立角色、场景和道具库。</p>
              </div>
            ) : (
              <section className="space-y-6">
                {grouped.map((group) => (
                  <div key={`${group.ownerType}:${group.ownerId}`} className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Badge variant={ownerVariant(group.ownerType)}>{ownerLabels[group.ownerType]}</Badge>
                      <h3 className="text-sm font-semibold text-[--text-primary]">{group.ownerName}</h3>
                      <span className="text-xs text-[--text-muted]">
                        {group.slots.filter((slot) => slot.status === "READY").length}/{group.slots.length}
                      </span>
                    </div>
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                      {group.slots.map((slot) => (
                        <SlotCard
                          key={slot.id}
                          slot={slot}
                          onGenerate={generateMock}
                          generating={generating === slot.id}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
