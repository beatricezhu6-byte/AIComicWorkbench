"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileText, Loader2, Sparkles, Upload, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-fetch";
import { formatCredits } from "@/lib/billing/credits";
import type { ProductionPackage } from "@/lib/orders/packages";

export function ClientProjectWizard() {
  const locale = useLocale();
  const router = useRouter();
  const [packages, setPackages] = useState<ProductionPackage[]>([]);
  const [title, setTitle] = useState("");
  const [script, setScript] = useState("");
  const [packageId, setPackageId] = useState<ProductionPackage["id"]>("trial");
  const [loading, setLoading] = useState(false);
  const [fileLoading, setFileLoading] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    apiFetch("/api/orders/packages")
      .then((response) => response.json())
      .then((data: { packages: ProductionPackage[] }) => setPackages(data.packages))
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  const selected = packages.find((item) => item.id === packageId) ?? packages[0];

  async function parseScriptFile(file: File) {
    setFileLoading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await apiFetch("/api/scripts/parse", { method: "POST", body: formData });
      const data = await response.json() as { text?: string; error?: string };
      if (!response.ok || !data.text) throw new Error(data.error || "文件解析失败，请重试");
      setScript(data.text);
      setFileName(file.name);
    } catch (err) {
      setFileName(null);
      setError(err instanceof Error ? err.message : "文件解析失败，请重试");
    } finally {
      setFileLoading(false);
    }
  }

  async function createProject() {
    if (!title.trim() || !selected) return;
    setLoading(true);
    setError(null);
    try {
      const response = await apiFetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          script,
          idea: `${selected.name} / ${selected.quality} / ${selected.deliveryTime}`,
          targetDuration: selected.episodeLimit * 60,
        }),
      });
      const project = await response.json() as { id: string };
      // Every new project starts at the overview; it is the single customer entry point.
      router.push(`/${locale}/project/${project.id}/client`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-lg border border-[--border-subtle] bg-white p-5">
      <div className="mb-5 flex items-center gap-2">
        <Sparkles className="h-5 w-5 text-primary" />
        <div>
          <h2 className="text-base font-semibold text-[--text-primary]">创建新项目</h2>
          <p className="mt-1 text-xs text-[--text-muted]">选择制作套餐，填写项目名称；剧本可以现在粘贴，也可以创建后上传文件。</p>
        </div>
      </div>

      {error && <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}

      <div className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="space-y-4">
          <div>
            <label className="text-xs font-medium text-[--text-muted]" htmlFor="project-title">项目名称</label>
            <input
              id="project-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className="mt-2 h-10 w-full rounded-lg border border-[--border-subtle] px-3 text-sm outline-none focus:border-primary"
              placeholder="例如：都市逆袭漫剧"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-[--text-muted]" htmlFor="project-script">剧本内容</label>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                ref={inputRef}
                type="file"
                accept=".txt,.docx,.pdf,.md,.markdown"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void parseScriptFile(file);
                  event.target.value = "";
                }}
              />
              <Button type="button" variant="outline" onClick={() => inputRef.current?.click()} disabled={fileLoading}>
                {fileLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                {fileLoading ? "正在解析文件" : "直接上传文件"}
              </Button>
              <span className="text-xs text-[--text-muted]">支持 DOCX、PDF、TXT，最大 20 MB</span>
              {fileName && (
                <span className="inline-flex max-w-full items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-xs text-emerald-700">
                  <FileText className="h-3.5 w-3.5" />
                  <span className="max-w-[220px] truncate">{fileName}</span>
                  <button type="button" aria-label="移除文件" className="ml-1 rounded p-0.5 hover:bg-emerald-100" onClick={() => { setFileName(null); setScript(""); }}>
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              )}
            </div>
            <textarea
              id="project-script"
              value={script}
              onChange={(event) => setScript(event.target.value)}
              rows={7}
              className="mt-2 w-full rounded-lg border border-[--border-subtle] p-3 text-sm outline-none focus:border-primary"
              placeholder="可以先粘贴一段剧本；也可以留空，创建后上传 DOCX/PDF/TXT。"
            />
          </div>
        </div>

        <div className="space-y-3">
          <p className="text-xs font-medium text-[--text-muted]">选择制作套餐</p>
          <div className="grid gap-2">
            {packages.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPackageId(item.id)}
                className={`rounded-lg border p-4 text-left transition-colors ${packageId === item.id ? "border-primary bg-primary/5" : "border-[--border-subtle] hover:bg-[--surface]"}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[--text-primary]">{item.name}</h3>
                    <p className="mt-1 text-xs leading-5 text-[--text-muted]">{item.description}</p>
                  </div>
                  <Badge variant={packageId === item.id ? "default" : "outline"}>{formatCredits(item.credits)}</Badge>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {item.features.map((feature) => (
                    <span key={feature} className="rounded-md bg-[--surface] px-2 py-1 text-[11px] text-[--text-secondary]">
                      {feature}
                    </span>
                  ))}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-5 flex justify-end">
        <Button onClick={createProject} disabled={loading || fileLoading || !title.trim() || !selected}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
          创建项目
        </Button>
      </div>
    </section>
  );
}
