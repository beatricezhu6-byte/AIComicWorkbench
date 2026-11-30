"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  CircleHelp,
  ClipboardCheck,
  Coins,
  KeyRound,
  PackageCheck,
  UploadCloud,
  UsersRound,
  WandSparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";

type GuideMode = "client" | "project" | "admin";
type GuideStep = {
  icon: typeof UploadCloud;
  title: string;
  text: string;
};

interface FirstUseGuideProps {
  mode: GuideMode;
  locale: string;
  projectId?: string;
  className?: string;
  buttonClassName?: string;
  autoOpen?: boolean;
}

const storageKeys: Record<GuideMode, string> = {
  client: "aicomic:first-use:client:v3",
  project: "aicomic:first-use:project:v3",
  admin: "aicomic:first-use:admin:v3",
};

function clientGuide(locale: string, projectId?: string) {
  return {
    eyebrow: projectId ? "\u5f53\u524d\u9879\u76ee\u6307\u5f15" : "\u9996\u6b21\u4f7f\u7528\u6307\u5f15",
    title: "\u5148\u5b8c\u6210\u4e00\u6761\u6700\u77ed\u5236\u4f5c\u8def\u7ebf",
    description: "\u5ba2\u6237\u53ea\u9700\u8981\u7406\u89e3 5 \u6b65\uff1a\u4e0a\u4f20\u5267\u672c\u3001\u786e\u8ba4\u79ef\u5206\u3001\u5236\u4f5c\u4e2d\u3001\u9a8c\u6536\u3001\u4ea4\u4ed8\u3002\u590d\u6742\u751f\u4ea7\u7ec6\u8282\u653e\u5728\u9879\u76ee\u5de5\u4f5c\u533a\u5c55\u5f00\u3002",
    primaryHref: projectId ? `/${locale}/project/${projectId}/client` : `/${locale}/projects`,
    primaryLabel: projectId ? "\u6253\u5f00\u9879\u76ee\u6982\u89c8" : "\u521b\u5efa\u7b2c\u4e00\u4e2a\u9879\u76ee",
    secondaryHref: `/${locale}/account`,
    secondaryLabel: "\u67e5\u770b\u4e2a\u4eba\u4e2d\u5fc3",
    note: "\u5efa\u8bae\u5148\u521b\u5efa\u9879\u76ee\u5e76\u4e0a\u4f20\u5267\u672c\uff0c\u7cfb\u7edf\u4f1a\u6309\u6b65\u9aa4\u5f15\u5bfc\u540e\u7eed\u5236\u4f5c\u3002",
    steps: [
      { icon: UploadCloud, title: "\u4e0a\u4f20\u5267\u672c", text: "\u63d0\u4ea4 DOCX\u3001PDF \u6216 TXT \u5267\u672c\uff0c\u9879\u76ee\u4f1a\u81ea\u52a8\u8fdb\u5165\u4e0b\u4e00\u6b65\u3002" },
      { icon: Coins, title: "\u786e\u8ba4\u79ef\u5206", text: "\u67e5\u770b\u672c\u6b21\u5236\u4f5c\u6240\u9700\u79ef\u5206\u548c\u5f53\u524d\u4f59\u989d\u3002" },
      { icon: WandSparkles, title: "\u5236\u4f5c\u4e2d", text: "\u5206\u96c6\u3001\u89d2\u8272\u3001\u5206\u955c\u3001\u753b\u9762\u3001\u914d\u97f3\u548c\u8d28\u68c0\u5728\u8fd9\u91cc\u5c55\u5f00\u3002" },
      { icon: ClipboardCheck, title: "\u9a8c\u6536", text: "\u67e5\u770b\u6210\u7247\u3001\u95ee\u9898\u6e05\u5355\u548c\u5236\u4f5c\u72b6\u6001\uff0c\u6709\u95ee\u9898\u53ef\u518d\u8c03\u6574\u3002" },
      { icon: PackageCheck, title: "\u4ea4\u4ed8", text: "\u5bfc\u51fa\u6210\u7247\u548c\u4ea4\u4ed8\u5305\uff0c\u83b7\u53d6\u53ef\u9a8c\u6536\u7684\u9879\u76ee\u7ed3\u679c\u3002" },
    ] satisfies GuideStep[],
  };
}

function adminGuide(locale: string) {
  return {
    eyebrow: "\u7ba1\u7406\u5458\u9996\u6b21\u4f7f\u7528",
    title: "\u4e0a\u7ebf\u524d\u5148\u5b8c\u6210\u8fd9 5 \u4ef6\u4e8b",
    description: "\u540e\u53f0\u53ea\u7ed9\u5185\u90e8\u4f7f\u7528\uff1a\u6e20\u9053\u914d\u7f6e\u3001\u6210\u672c\u3001\u6bdb\u5229\u3001\u8ba2\u5355\u548c\u7528\u6237\u884c\u4e3a\u90fd\u653e\u5728\u8fd9\u91cc\uff0c\u5ba2\u6237\u7aef\u4e0d\u4f1a\u770b\u5230\u3002",
    primaryHref: `/${locale}/admin/control#api`,
    primaryLabel: "\u914d\u7f6e\u6e20\u9053",
    secondaryHref: `/${locale}/admin/finance`,
    secondaryLabel: "\u770b\u8d22\u52a1\u603b\u89c8",
    note: "\u5148\u8dd1\u901a\u5b8c\u6574\u5236\u4f5c\u94fe\u8def\uff0c\u518d\u6253\u5f00\u771f\u5b9e\u751f\u4ea7\u6e20\u9053\u3002",
    steps: [
      { icon: KeyRound, title: "\u914d\u7f6e\u751f\u4ea7\u6e20\u9053", text: "\u5206\u522b\u7ba1\u7406\u6587\u672c\u3001\u56fe\u7247\u3001\u89c6\u9891\u548c\u914d\u97f3\u80fd\u529b\u3002" },
      { icon: Coins, title: "\u786e\u8ba4\u79ef\u5206\u4ef7\u683c", text: "\u5ba2\u6237\u770b\u79ef\u5206\uff1b\u4f60\u5728\u540e\u53f0\u770b\u6210\u672c\u3001\u5229\u6da6\u7a7a\u95f4\u548c\u5f02\u5e38\u6263\u8d39\u3002" },
      { icon: UsersRound, title: "\u68c0\u67e5\u7528\u6237\u4e0e\u8ba2\u5355", text: "\u67e5\u770b\u9879\u76ee\u521b\u5efa\u3001\u5145\u503c\u5230\u8d26\u3001\u5236\u4f5c\u8fdb\u5ea6\u548c\u5f85\u786e\u8ba4\u8ba2\u5355\u3002" },
      { icon: Activity, title: "\u6253\u5f00\u65e5\u5fd7\u5ba1\u8ba1", text: "\u8bb0\u5f55\u5931\u8d25\u3001\u91cd\u8bd5\u3001\u914d\u7f6e\u53d8\u66f4\u548c\u5173\u952e\u64cd\u4f5c\u3002" },
      { icon: BarChart3, title: "\u5224\u65ad\u4e0a\u7ebf\u72b6\u6001", text: "\u5f53\u6d41\u7a0b\u7a33\u5b9a\u3001\u8d28\u68c0\u8fbe\u6807\u3001\u6210\u672c\u53ef\u63a7\u540e\u518d\u6b63\u5f0f\u653e\u91cf\u3002" },
    ] satisfies GuideStep[],
  };
}

export function FirstUseGuide({ mode, locale, projectId, className, buttonClassName, autoOpen = true }: FirstUseGuideProps) {
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [showTip, setShowTip] = useState(false);
  const guide = useMemo(() => mode === "admin" ? adminGuide(locale) : clientGuide(locale, projectId), [locale, mode, projectId]);

  useEffect(() => {
    setMounted(true);
    if (!autoOpen) return;
    try {
      if (localStorage.getItem(storageKeys[mode]) !== "dismissed") setShowTip(true);
    } catch {
      setShowTip(true);
    }
  }, [autoOpen, mode]);

  function dismiss() {
    try {
      localStorage.setItem(storageKeys[mode], "dismissed");
    } catch {
      // Some restricted browser contexts can block localStorage.
    }
    setOpen(false);
    setShowTip(false);
  }

  if (!mounted) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={buttonClassName ?? "inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-300 transition hover:bg-white/10 hover:text-white"}
      >
        <CircleHelp className="h-4 w-4" />
        {"\u65b0\u624b\u6307\u5f15"}
      </button>

      {showTip && !open && (
        <div className="fixed bottom-5 right-5 z-[70] w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white p-4 text-slate-950 shadow-2xl shadow-slate-950/15">
          <button
            type="button"
            onClick={dismiss}
            className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="\u5173\u95ed\u63d0\u793a"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="flex items-start gap-3 pr-7">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-primary">
              <CircleHelp className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-950">{"\u65b0\u9879\u76ee\u53ef\u4ee5\u6309\u6307\u5f15\u5f00\u59cb"}</p>
              <p className="mt-1 text-xs leading-5 text-slate-600">{"\u6309 5 \u6b65\u5b8c\u6210\u9879\u76ee\uff1a\u63d0\u4ea4\u5267\u672c\u3001\u786e\u8ba4\u79ef\u5206\u3001\u67e5\u770b\u5236\u4f5c\u3001\u9a8c\u6536\u548c\u4ea4\u4ed8\u3002"}</p>
            </div>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <Button variant="outline" size="sm" className="text-slate-700" onClick={dismiss}>{"\u77e5\u9053\u4e86"}</Button>
            <Button size="sm" onClick={() => { setShowTip(false); setOpen(true); }}>{"\u67e5\u770b\u6307\u5f15"}</Button>
          </div>
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
          <section className={`relative grid w-full max-w-3xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl shadow-slate-950/20 md:grid-cols-[0.9fr_1.1fr] ${className ?? ""}`}>
            <button
              type="button"
              onClick={dismiss}
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-slate-700"
              aria-label="\u5173\u95ed\u65b0\u624b\u6307\u5f15"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex flex-col justify-between bg-[#101b2b] p-6 text-white">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sky-300">{guide.eyebrow}</p>
                <h2 className="mt-3 font-display text-2xl font-bold leading-8">{guide.title}</h2>
                <p className="mt-3 text-sm leading-6 text-slate-300">{guide.description}</p>
              </div>
              <div className="mt-8 rounded-lg border border-white/10 bg-white/5 p-4">
                <div className="flex items-start gap-2 text-xs leading-5 text-slate-300">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  {guide.note}
                </div>
              </div>
            </div>

            <div className="p-6">
              <div className="space-y-3 text-slate-950">
                {guide.steps.map(({ icon: Icon, title, text }, index) => (
                  <article key={title} className="grid grid-cols-[2rem_1fr] gap-3 rounded-lg border border-slate-200 bg-white p-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-primary">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold text-slate-950">{title}</h3>
                        <span className="text-xs font-semibold text-slate-400">{index + 1}/5</span>
                      </div>
                      <p className="mt-1 text-xs leading-5 text-slate-600">{text}</p>
                    </div>
                  </article>
                ))}
              </div>

              <div className="mt-5 flex flex-col gap-3 border-t border-slate-200 pt-4">
                <div className="text-xs text-slate-500">{"\u5173\u95ed\u540e\u4f1a\u8bb0\u4f4f\uff1b\u4fa7\u8fb9\u680f\u53ef\u968f\u65f6\u91cd\u65b0\u6253\u5f00\u3002"}</div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Link href={guide.secondaryHref}>
                    <Button variant="outline" size="sm" className="text-slate-700" onClick={dismiss}>{guide.secondaryLabel}</Button>
                  </Link>
                  <Link href={guide.primaryHref}>
                    <Button size="sm" onClick={dismiss}>
                      {guide.primaryLabel}
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
