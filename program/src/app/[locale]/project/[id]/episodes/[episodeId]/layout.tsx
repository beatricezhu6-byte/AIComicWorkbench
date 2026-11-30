"use client";

import { useEffect, use } from "react";
import { useProjectStore } from "@/stores/project-store";
import { ProjectNav } from "@/components/editor/project-nav";
import { AlertTriangle, Loader2, PackageCheck, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function EpisodeLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string; id: string; episodeId: string }>;
}) {
  const { locale, id, episodeId } = use(params);
  const t = useTranslations("common");
  const { project, loading, error, fetchProject } = useProjectStore();

  useEffect(() => {
    fetchProject(id, episodeId);
  }, [id, episodeId, fetchProject]);

  if (loading || !project) {
    if (error) {
      return (
        <div className="flex min-h-[60vh] items-center justify-center bg-[--surface] p-6">
          <section className="w-full max-w-2xl rounded-xl border border-[--border-subtle] bg-white p-8 text-center shadow-[0_20px_60px_rgba(15,23,42,0.08)]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="mt-5 font-display text-2xl font-bold text-[--text-primary]">
              暂时没有找到这个分集
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-[--text-secondary]">
              可能是项目或分集编号已变化，或者当前账号没有这个项目的数据。请从项目列表重新进入导演台。
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link href={`/${locale}/projects`}>
                <Button>
                  <PackageCheck className="h-4 w-4" />
                  打开项目列表
                </Button>
              </Link>
              <Button variant="outline" onClick={() => fetchProject(id, episodeId)} disabled={loading}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                重新加载
              </Button>
            </div>
            <p className="mt-5 text-xs text-[--text-muted]">错误信息：{error}</p>
          </section>
        </div>
      );
    }

    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <p className="ml-2 text-sm text-[--text-muted]">{t("loading")}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-1">
      <ProjectNav projectId={id} episodeId={episodeId} />
      <main className="flex-1 bg-[--surface] p-6 pb-24 lg:pb-6 min-w-0">
        {children}
      </main>
    </div>
  );
}
