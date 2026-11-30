"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleUserRound, Clapperboard, FolderKanban, Home, Sparkles } from "lucide-react";
import { FirstUseGuide } from "@/components/first-use-guide";
import { LogoIcon } from "@/components/logo";

export function ClientAppShell({ locale, children }: { locale: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const isProject = pathname.includes("/project/");
  const isAdmin = pathname.includes("/admin/");
  const isLogin = pathname.endsWith("/login");
  if (isProject || isAdmin || isLogin) return <>{children}</>;

  const items = [
    { href: `/${locale}`, label: "工作台", icon: Home, exact: true },
    { href: `/${locale}/projects`, label: "我的项目", icon: FolderKanban },
    { href: `/${locale}/tools/script`, label: "剧本与分镜", icon: Clapperboard },
    { href: `/${locale}/tools/generate`, label: "智能生成", icon: Sparkles },
  ];

  return (
    <div className="flex min-h-screen bg-[--surface]">
      <aside className="sticky top-0 hidden h-screen w-60 flex-shrink-0 flex-col bg-[#101b2b] text-white lg:flex">
        <Link href={`/${locale}`} className="flex h-16 items-center gap-3 border-b border-white/10 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[--primary] text-white">
            <LogoIcon size={19} />
          </div>
          <div>
            <div className="font-display text-sm font-semibold">AI漫剧工作台</div>
            <div className="mt-0.5 text-[10px] text-slate-400">从剧本到成片，一站式制作</div>
          </div>
        </Link>
        <nav className="flex-1 space-y-1 px-3 py-5">
          <div className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">工作区</div>
          {items.slice(0, 2).map(({ href, label, icon: Icon, exact }) => {
            const active = exact ? pathname === href : pathname.startsWith(href);
            return (
              <Link
                key={label}
                href={href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                  active ? "bg-white/10 font-medium text-white" : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            );
          })}
          <div className="mt-7 px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">创作工具</div>
          {items.slice(2).map(({ href, label, icon: Icon }) => {
            const active = pathname.startsWith(href);
            return (
              <Link
                key={label}
                href={href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                  active ? "bg-white/10 font-medium text-white" : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-4">
          <FirstUseGuide mode="client" locale={locale} buttonClassName="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-300 transition hover:bg-white/10 hover:text-white" />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-16 flex-shrink-0 items-center justify-between border-b border-[--border-subtle] bg-white/90 px-4 backdrop-blur-xl lg:px-8">
          <div className="flex items-center gap-3 lg:hidden">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[--primary]/10 text-[--primary]">
              <LogoIcon size={16} />
            </div>
            <span className="font-display text-sm font-semibold text-[--text-primary]">AI漫剧工作台</span>
          </div>
          <div className="hidden items-center gap-2 text-xs text-[--text-muted] lg:flex">
            <span className="h-2 w-2 rounded-full bg-[--success]" />
            系统运行正常
          </div>
          <div className="flex items-center gap-2">
            <Link href={`/${locale}/account`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-[--text-secondary] hover:bg-[--surface]">
              <CircleUserRound className="h-4 w-4" />
              个人中心
            </Link>
          </div>
        </header>
        <main className="flex-1 p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
