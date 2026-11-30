"use client";

import Link from "next/link";
import { useLocale } from "next-intl";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  ClipboardCheck,
  KeyRound,
  LayoutDashboard,
  ReceiptText,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { FirstUseGuide } from "@/components/first-use-guide";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const locale = useLocale();
  const pathname = usePathname();
  if (pathname.endsWith("/admin/login")) return <>{children}</>;

  const links = [
    { href: `/${locale}/admin/control`, label: "总览控制台", icon: LayoutDashboard },
    { href: `/${locale}/admin/readiness`, label: "上线检查", icon: ClipboardCheck },
    { href: `/${locale}/admin/finance`, label: "财务与成本", icon: BarChart3 },
    { href: `/${locale}/admin/users`, label: "用户与订单", icon: ReceiptText },
    { href: `/${locale}/admin/api`, label: "API 渠道管理", icon: KeyRound },
    { href: `/${locale}/admin/logs`, label: "日志审计", icon: Activity },
  ];

  return (
    <div className="flex min-h-screen bg-[--surface]">
      <aside className="sticky top-0 hidden h-screen w-60 flex-shrink-0 flex-col bg-[#101b2b] text-white lg:flex">
        <Link href={`/${locale}/admin/control`} className="flex h-16 items-center gap-3 border-b border-white/10 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-sm font-bold">AI</div>
          <div>
            <div className="text-sm font-semibold">AI漫剧工作台</div>
            <div className="mt-0.5 text-[10px] text-slate-400">管理员运营中心</div>
          </div>
        </Link>
        <nav className="flex-1 space-y-1 px-3 py-5">
          <div className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">运营平台</div>
          {links.map(({ href, label, icon: Icon }) => {
            const baseHref = href.split("#")[0];
            const active = pathname === baseHref;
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
        <div className="space-y-2 border-t border-white/10 p-4">
          <FirstUseGuide mode="admin" locale={locale} buttonClassName="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-300 transition hover:bg-white/10 hover:text-white" />
          <span className="flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="h-4 w-4" />
            用户端不可见
          </span>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[--border-subtle] bg-white/95 px-4 backdrop-blur lg:px-8">
          <div className="flex items-center gap-2 text-sm font-semibold text-[--text-primary]">
            <ShieldCheck className="h-4 w-4 text-blue-600" />
            管理员工作区
          </div>
          <Link
            href={`/${locale}/admin/account`}
            className={`flex h-8 items-center gap-2 rounded-lg px-2 text-xs transition ${
              pathname === `/${locale}/admin/account`
                ? "bg-[--surface] font-medium text-[--text-primary]"
                : "text-[--text-muted] hover:bg-[--surface] hover:text-[--text-primary]"
            }`}
          >
            <UserRound className="h-4 w-4" />
            账号设置
          </Link>
        </header>
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
