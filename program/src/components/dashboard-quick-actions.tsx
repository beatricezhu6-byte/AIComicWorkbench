"use client";

import { useState } from "react";
import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { ArrowRight, FileUp, LayoutDashboard, Loader2, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-fetch";

interface DashboardQuickActionsProps {
  latestProjectId?: string;
}

async function createProject(title: string): Promise<{ id: string }> {
  const response = await apiFetch("/api/projects", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title }),
  });
  if (!response.ok) throw new Error(`创建项目失败：HTTP ${response.status}`);
  return response.json() as Promise<{ id: string }>;
}

export function DashboardQuickActions({ latestProjectId }: DashboardQuickActionsProps) {
  const locale = useLocale();
  const router = useRouter();
  const [creating, setCreating] = useState<"import" | "demo" | null>(null);

  async function startImportProject() {
    setCreating("import");
    try {
      const project = await createProject(`新漫剧项目 ${new Date().toLocaleDateString("zh-CN")}`);
      router.push(`/${locale}/project/${project.id}/import`);
    } finally {
      setCreating(null);
    }
  }

  async function startDemoProject() {
    setCreating("demo");
    try {
      const project = await createProject("离线演示项目");
      router.push(`/${locale}/project/${project.id}/import`);
    } finally {
      setCreating(null);
    }
  }

  const actions = [
    {
      title: "导入剧本",
      description: "从 DOCX、PDF、TXT 开始，自动进入角色和资产预检。",
      icon: FileUp,
      button: "选择剧本",
      onClick: startImportProject,
      loading: creating === "import",
    },
    {
      title: "离线演示",
      description: "创建一个零成本验证项目，先跑流程和工作台。",
      icon: PlayCircle,
      button: "创建演示",
      onClick: startDemoProject,
      loading: creating === "demo",
    },
    {
      title: "继续生产",
      description: latestProjectId ? "回到最近项目的生产驾驶舱。" : "有项目后这里会直接回到工作台。",
      icon: LayoutDashboard,
      button: "打开工作台",
      href: latestProjectId ? `/${locale}/project/${latestProjectId}/workbench` : undefined,
      disabled: !latestProjectId,
    },
  ];

  return (
    <section className="grid gap-3 md:grid-cols-3">
      {actions.map((action) => {
        const Icon = action.icon;
        const content = (
          <div className="flex h-full flex-col justify-between rounded-lg border border-[--border-subtle] bg-white p-4 text-left transition hover:border-[--border-hover] hover:shadow-[0_2px_12px_rgba(0,0,0,0.06)]">
            <div>
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-semibold text-[--text-primary]">{action.title}</h3>
              <p className="mt-1 text-xs leading-5 text-[--text-secondary]">{action.description}</p>
            </div>
            <Button
              className="mt-4 justify-between"
              variant={action.disabled ? "outline" : "default"}
              disabled={action.disabled || action.loading}
              onClick={action.onClick}
            >
              <span className="flex items-center gap-2">
                {action.loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {action.button}
              </span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        );

        if (action.href && !action.disabled) {
          return (
            <a key={action.title} href={action.href} className="block">
              {content}
            </a>
          );
        }
        return <div key={action.title}>{content}</div>;
      })}
    </section>
  );
}
