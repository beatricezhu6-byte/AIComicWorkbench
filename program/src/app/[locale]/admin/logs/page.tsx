"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, Clock3, Loader2, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-fetch";

type Log = {
  id: string;
  type: string;
  title: string;
  detail: string;
  userId: string;
  projectTitle: string | null;
  createdAt: string;
};

const activityLabels: Record<string, string> = {
  "project.create": "客户创建项目",
  "script.upload": "客户上传文件",
  "workflow.run": "客户启动制作",
  "workflow.failed": "制作异常",
  "billing.recharge": "用户充值",
  "billing.order.create": "提交订单",
  "billing.order.confirm": "确认到账",
  "billing.order.webhook": "支付回调",
  "admin.config.update": "后台配置",
};

export default function AdminLogsPage() {
  const [logs, setLogs] = useState<Log[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(() => {
    setLoading(true);
    setError(null);
    apiFetch("/api/admin/control")
      .then(async (response) => {
        const data = (await response.json()) as { activities: Log[] };
        setLogs(data.activities);
      })
      .catch((err) => setError(err instanceof Error ? err.message : String(err)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    queueMicrotask(loadLogs);
  }, [loadLogs]);

  return (
    <main className="p-4 lg:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <section className="rounded-lg border border-[--border-subtle] bg-white p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-600">管理员专用</p>
              <h1 className="mt-2 text-2xl font-bold">日志审计</h1>
              <p className="mt-1 text-sm text-[--text-secondary]">查看订单变化、积分流水、支付确认和后台配置变更。</p>
            </div>
            <Button variant="outline" onClick={loadLogs} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              刷新
            </Button>
          </div>
        </section>

        {error && <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}

        <section className="overflow-hidden rounded-lg border border-[--border-subtle] bg-white">
          <div className="flex items-center gap-2 border-b border-[--border-subtle] p-4">
            <Activity className="h-4 w-4 text-blue-600" />
            <h2 className="text-sm font-semibold">最近操作记录</h2>
            <span className="ml-auto text-xs text-[--text-muted]">{logs.length} 条</span>
          </div>
          {loading ? (
            <div className="flex min-h-48 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
          ) : logs.length === 0 ? (
            <p className="p-8 text-center text-sm text-[--text-muted]">暂无操作记录</p>
          ) : (
            <div className="divide-y divide-[--border-subtle]">
              {logs.map((log) => (
                <article key={log.id} className="grid gap-3 p-4 md:grid-cols-[150px_1fr_180px] md:items-start">
                  <div className="flex items-center gap-2 text-xs text-[--text-muted]">
                    <Clock3 className="h-3.5 w-3.5" />
                    {new Date(log.createdAt).toLocaleString("zh-CN")}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline">{activityLabels[log.type] ?? log.type}</Badge>
                      <strong className="text-sm">{log.title}</strong>
                    </div>
                    <p className="mt-1 text-xs text-[--text-secondary]">{log.detail || "无详细说明"}</p>
                  </div>
                  <div className="text-xs text-[--text-muted]">
                    操作人：{log.userId}
                    <br />
                    类型：{log.projectTitle ? "客户项目记录" : "账户级操作"}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
