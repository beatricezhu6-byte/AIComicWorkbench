"use client";

import { useState } from "react";
import { Bot, CheckCircle2, CircleAlert, Loader2, Play, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-fetch";
import type { AutopilotPlan, EpisodeWorkflowSummary } from "@/lib/episode-workflow";

interface AutopilotStatusResponse {
  plan: AutopilotPlan;
  summary: EpisodeWorkflowSummary;
}

interface AutopilotStatusPanelProps {
  projectId: string;
  episodeId: string;
  disabled?: boolean;
  onStarted?: () => Promise<void> | void;
}

function statusVariant(status: EpisodeWorkflowSummary["deliveryStatus"]) {
  switch (status) {
    case "DELIVERABLE":
      return "success";
    case "NEEDS_REVIEW":
    case "BLOCKED":
      return "destructive";
    case "WAITING_ON_QUEUE":
    case "IN_PROGRESS":
      return "warning";
    default:
      return "default";
  }
}

function statusLabel(status: EpisodeWorkflowSummary["deliveryStatus"]): string {
  switch (status) {
    case "DELIVERABLE":
      return "可交付";
    case "NEEDS_REVIEW":
      return "需复核";
    case "BLOCKED":
      return "已阻塞";
    case "WAITING_ON_QUEUE":
      return "排队中";
    case "IN_PROGRESS":
      return "生产中";
    case "READY_TO_START":
      return "可开始";
  }
}

export function AutopilotStatusPanel({
  projectId,
  episodeId,
  disabled,
  onStarted,
}: AutopilotStatusPanelProps) {
  const [status, setStatus] = useState<AutopilotStatusResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refreshStatus() {
    setLoading(true);
    setError(null);
    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/episodes/${episodeId}/autopilot`,
      );
      const data = await response.json() as AutopilotStatusResponse;
      setStatus(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  async function startAutopilot() {
    setStarting(true);
    setError(null);
    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/episodes/${episodeId}/autopilot`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dryRun: false, continueUntilBlocked: true }),
        },
      );
      const data = await response.json() as AutopilotStatusResponse;
      setStatus(data);
      await onStarted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setStarting(false);
    }
  }

  const summary = status?.summary;
  const firstAction = status?.plan.actions[0];
  const busy = loading || starting || disabled;

  return (
    <div className="rounded-xl border border-[--border-subtle] bg-[--surface] px-4 py-3">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Bot className="h-4 w-4 text-primary" />
            <span className="text-sm font-semibold text-[--text-primary]">分集自动流程</span>
            {summary && (
              <Badge variant={statusVariant(summary.deliveryStatus)}>
                {statusLabel(summary.deliveryStatus)}
              </Badge>
            )}
          </div>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="h-2 w-full max-w-xs overflow-hidden rounded-full bg-[--surface-hover]">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${summary?.progressPercent ?? 0}%` }}
              />
            </div>
            <span className="text-xs text-[--text-muted]">
              {summary ? `${summary.progressPercent}% / ${summary.currentStep}` : "尚未检查"}
            </span>
          </div>
          {(summary?.nextAction || summary?.blockedReason || firstAction?.reason || error) && (
            <p className="mt-2 truncate text-xs text-[--text-secondary]">
              {error ?? summary?.blockedReason ?? summary?.nextAction ?? firstAction?.reason}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refreshStatus}
            disabled={busy}
            title="刷新自动流程状态"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            检查
          </Button>
          <Button
            type="button"
            variant={summary?.deliveryStatus === "NEEDS_REVIEW" ? "destructive" : "default"}
            size="sm"
            onClick={startAutopilot}
            disabled={busy || summary?.deliveryStatus === "DELIVERABLE"}
            title="启动零成本离线自动流程"
          >
            {starting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            离线启动
          </Button>
          {summary?.deliveryStatus === "DELIVERABLE" && <CheckCircle2 className="h-4 w-4 text-[--success]" />}
          {summary?.deliveryStatus === "NEEDS_REVIEW" && <CircleAlert className="h-4 w-4 text-destructive" />}
        </div>
      </div>
    </div>
  );
}
