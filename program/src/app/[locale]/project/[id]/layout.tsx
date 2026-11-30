"use client";

import { use, useEffect } from "react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertTriangle, ArrowLeft, Bot, CircleUserRound, Coins, Film, FolderKanban, Loader2, PanelsTopLeft, RefreshCw, Settings2 } from "lucide-react";
import { FirstUseGuide } from "@/components/first-use-guide";
import { LogoIcon } from "@/components/logo";
import { useProjectStore } from "@/stores/project-store";
import { Button } from "@/components/ui/button";

export default function ProjectLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useTranslations("common");
  const locale = useLocale();
  const pathname = usePathname();
  const { project, loading, error, fetchProject } = useProjectStore();
  const navItems = [
    {
      href: `/${locale}/project/${id}/client`,
      label: "项目概览",
      icon: PanelsTopLeft,
      active: pathname === `/${locale}/project/${id}/client`,
    },
    {
      href: `/${locale}/project/${id}/workbench`,
      label: "生产工作流",
      icon: Bot,
      active:
        pathname === `/${locale}/project/${id}/workbench` ||
        pathname === `/${locale}/project/${id}/import`,
      iconClassName: "text-sky-300",
    },
    {
      href: `/${locale}/project/${id}/episodes`,
      label: "分集管理",
      icon: Film,
      active: pathname.startsWith(`/${locale}/project/${id}/episodes`),
    },
    {
      href: `/${locale}/project/${id}/assets/visual`,
      label: "素材库",
      icon: FolderKanban,
      active:
        pathname.startsWith(`/${locale}/project/${id}/assets`) ||
        pathname.startsWith(`/${locale}/project/${id}/bible`),
    },
    {
      href: `/${locale}/project/${id}/prompts`,
      label: "项目设置",
      icon: Settings2,
      active:
        pathname.startsWith(`/${locale}/project/${id}/prompts`) ||
        pathname.startsWith(`/${locale}/project/${id}/commercial-readiness`),
    },
  ];

  useEffect(() => {
    fetchProject(id);
  }, [id, fetchProject]);

  if (loading || !project) {
    if (error) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[--surface] p-6">
          <section className="w-full max-w-2xl rounded-xl border border-[--border-subtle] bg-white p-8 text-center shadow-[0_20px_60px_rgba(15,23,42,0.08)]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="mt-5 font-display text-2xl font-bold text-[--text-primary]">
              暂时没有找到这个项目
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-[--text-secondary]">
              可能是项目编号已变化，或者当前账号没有这个项目的数据。请从项目列表重新进入。
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link href={`/${locale}/projects`}>
                <Button>
                  <FolderKanban className="h-4 w-4" />
                  打开项目列表
                </Button>
              </Link>
              <Button variant="outline" onClick={() => fetchProject(id)} disabled={loading}>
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
      <div className="flex min-h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-sm text-[--text-muted]">{t("loading")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[--surface]">
      <aside className="sticky top-0 hidden h-screen w-56 flex-shrink-0 flex-col bg-[#101b2b] text-white lg:flex">
        <Link href={`/${locale}`} className="flex h-16 items-center gap-3 border-b border-white/10 px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[--primary] text-white">
            <LogoIcon size={17} />
          </div>
          <span className="font-display text-sm font-semibold">项目工作区</span>
        </Link>
        <div className="border-b border-white/10 px-4 py-4">
          <div className="truncate text-sm font-medium text-white">{project.title}</div>
          <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-400">
            <span className="h-1.5 w-1.5 rounded-full bg-[--success]" />
            制作中
          </div>
        </div>
        <nav className="space-y-1 px-3 py-4 text-sm">
          <div className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">项目中心</div>
          {navItems.map(({ href, label, icon: Icon, active, iconClassName }) => (
            <Link
              key={label}
              href={href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors ${
                active
                  ? "bg-white/10 font-medium text-white"
                  : "text-slate-300 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon className={`h-4 w-4 ${active && iconClassName ? iconClassName : ""}`} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto space-y-2 border-t border-white/10 p-3">
          <FirstUseGuide mode="project" locale={locale} projectId={id} buttonClassName="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-slate-400 hover:bg-white/10 hover:text-white" />
          <Link href={`/${locale}`} className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-slate-400 hover:bg-white/10 hover:text-white">
            <ArrowLeft className="h-4 w-4" />
            返回项目列表
          </Link>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 flex-shrink-0 items-center justify-between border-b border-[--border-subtle] bg-white/90 px-4 backdrop-blur-xl lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link href={`/${locale}`} className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-[--text-muted] hover:bg-[--surface] lg:hidden">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="h-4 w-px bg-[--border-subtle] lg:hidden" />
            <div className="flex min-w-0 items-center gap-2">
              <div className="hidden h-6 w-6 items-center justify-center rounded-lg bg-[--primary]/10 text-[--primary] lg:flex">
                <LogoIcon size={14} />
              </div>
              <h1 className="truncate font-display text-sm font-semibold text-[--text-primary]">{project.title}</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link href={`/${locale}/account/credits`} title="我的积分" className="flex h-8 items-center gap-2 rounded-lg px-2 text-xs text-[--text-muted] hover:bg-[--surface] hover:text-[--text-primary]">
              <Coins className="h-4 w-4" />
              <span className="hidden sm:inline">积分</span>
            </Link>
            <Link href={`/${locale}/account`} className="flex h-8 items-center gap-2 rounded-lg px-2 text-xs text-[--text-muted] hover:bg-[--surface] hover:text-[--text-primary]">
              <CircleUserRound className="h-4 w-4" />
              <span className="hidden sm:inline">个人中心</span>
            </Link>
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}
