"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import { CheckCircle2, KeyRound, Loader2, Save, Settings2, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-fetch";
import type { PublicModelApiConfig } from "@/lib/admin/system-config";

type EditableConfig = PublicModelApiConfig & {
  apiKey: string;
  secretKey: string;
  keepApiKey: boolean;
  keepSecretKey: boolean;
};

const labels: Record<string, string> = {
  text: "文本模型",
  image: "图片模型",
  video: "视频模型",
  tts: "配音模型",
};

function toEditable(config: PublicModelApiConfig): EditableConfig {
  return {
    ...config,
    apiKey: "",
    secretKey: "",
    keepApiKey: config.hasApiKey,
    keepSecretKey: config.hasSecretKey,
  };
}

export default function AdminApiPage() {
  const locale = useLocale();
  const [configs, setConfigs] = useState<EditableConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch("/api/admin/control")
      .then(async (response) => {
        const data = (await response.json()) as { configs: PublicModelApiConfig[] };
        setConfigs(data.configs.map(toEditable));
      })
      .catch((err) => setError(err instanceof Error ? err.message : String(err)))
      .finally(() => setLoading(false));
  }, []);

  function updateConfig(channel: string, patch: Partial<EditableConfig>) {
    setSaved(false);
    setConfigs((items) => items.map((item) => (item.channel === channel ? { ...item, ...patch } : item)));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const response = await apiFetch("/api/admin/control", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "saveConfigs",
          configs: configs.map((item) => ({
            channel: item.channel,
            enabled: item.enabled,
            provider: item.provider,
            baseUrl: item.baseUrl,
            modelId: item.modelId,
            apiKey: item.apiKey,
            secretKey: item.secretKey,
            keepApiKey: item.keepApiKey && !item.apiKey,
            keepSecretKey: item.keepSecretKey && !item.secretKey,
            note: item.note,
          })),
        }),
      });
      const payload = (await response.json()) as { configs: PublicModelApiConfig[] };
      setConfigs(payload.configs.map(toEditable));
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="p-4 lg:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <section className="rounded-lg border border-[--border-subtle] bg-white p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-600">管理员专用</p>
              <h1 className="mt-2 text-2xl font-bold">API 渠道管理</h1>
              <p className="mt-1 text-sm text-[--text-secondary]">分别配置文本、图片、视频和配音通道。用户端只看到积分，不看到密钥和真实成本。</p>
            </div>
            <Link href={`/${locale}/admin/readiness`}>
              <Button variant="outline"><Settings2 className="h-4 w-4" />查看上线检查</Button>
            </Link>
          </div>
        </section>

        {error && <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}
        {saved && <div className="rounded-lg border border-[--success]/30 bg-[--success]/5 p-4 text-sm text-[--success]">API 配置已保存。</div>}

        {loading ? (
          <div className="flex min-h-48 items-center justify-center rounded-lg border border-[--border-subtle] bg-white">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : (
          <form onSubmit={save} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              {configs.map((config) => (
                <section key={config.channel} className="rounded-lg border border-[--border-subtle] bg-white p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                        <KeyRound className="h-5 w-5" />
                      </div>
                      <div>
                        <h2 className="font-semibold">{labels[config.channel] ?? config.channel}</h2>
                        <p className="text-xs text-[--text-muted]">{config.note}</p>
                      </div>
                    </div>
                    <Badge variant={config.enabled ? "success" : "warning"}>
                      {config.enabled ? <CheckCircle2 className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
                      {config.enabled ? "已启用" : "未启用"}
                    </Badge>
                  </div>

                  <div className="mt-5 grid gap-3">
                    <label className="flex items-center justify-between rounded-lg bg-[--surface] px-3 py-2 text-sm">
                      <span>启用真实通道</span>
                      <input type="checkbox" checked={config.enabled} onChange={(event) => updateConfig(config.channel, { enabled: event.target.checked })} />
                    </label>
                    <input value={config.provider} onChange={(event) => updateConfig(config.channel, { provider: event.target.value })} className="h-10 rounded-lg border border-[--border-subtle] px-3 text-sm outline-none focus:border-primary" placeholder="服务商，例如 openai / volcengine / aliyun" />
                    <input value={config.modelId} onChange={(event) => updateConfig(config.channel, { modelId: event.target.value })} className="h-10 rounded-lg border border-[--border-subtle] px-3 text-sm outline-none focus:border-primary" placeholder="模型 ID" />
                    <input value={config.baseUrl} onChange={(event) => updateConfig(config.channel, { baseUrl: event.target.value })} className="h-10 rounded-lg border border-[--border-subtle] px-3 text-sm outline-none focus:border-primary" placeholder="接口地址，可留空使用默认地址" />
                    <input type="password" value={config.apiKey} onChange={(event) => updateConfig(config.channel, { apiKey: event.target.value, keepApiKey: !event.target.value && config.hasApiKey })} className="h-10 rounded-lg border border-[--border-subtle] px-3 text-sm outline-none focus:border-primary" placeholder={config.hasApiKey ? `已保存：${config.apiKeyMasked}` : "API Key"} />
                    <input type="password" value={config.secretKey} onChange={(event) => updateConfig(config.channel, { secretKey: event.target.value, keepSecretKey: !event.target.value && config.hasSecretKey })} className="h-10 rounded-lg border border-[--border-subtle] px-3 text-sm outline-none focus:border-primary" placeholder={config.hasSecretKey ? `已保存：${config.secretKeyMasked}` : "Secret Key / AK/SK（没有可留空）"} />
                  </div>
                </section>
              ))}
            </div>
            <div className="sticky bottom-4 flex justify-end">
              <Button disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                保存 API 配置
              </Button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
