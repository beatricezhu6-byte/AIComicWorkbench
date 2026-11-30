import { db } from "@/lib/db";
import { projects } from "@/lib/db/schema";
import { USER_ID_COOKIE } from "@/lib/auth/role";
import { desc, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import Link from "next/link";
import { Clapperboard, LogIn } from "lucide-react";
import { ClientProjectWizard } from "@/components/client-project-wizard";
import { ProjectCard } from "@/components/project-card";

export default async function DashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const cookieStore = await cookies();
  const userId = cookieStore.get(USER_ID_COOKIE)?.value ?? "";

  const allProjects = userId
    ? await db
      .select()
      .from(projects)
      .where(eq(projects.userId, userId))
      .orderBy(desc(projects.createdAt))
    : [];

  if (!userId) {
    return (
      <div className="flex min-h-[520px] items-center justify-center">
        <div className="max-w-md rounded-lg border border-[--border-subtle] bg-white p-6 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10">
            <LogIn className="h-6 w-6 text-primary" />
          </div>
          <h1 className="font-display text-xl font-bold text-[--text-primary]">进入 AI 漫剧工作台</h1>
          <p className="mt-2 text-sm leading-6 text-[--text-secondary]">登录后可以创建项目、提交订单、查看制作进度和下载成片。</p>
          <Link href={`/${locale}/login`}>
            <span className="mt-5 inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-white">去登录</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-page-in space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10">
            <Clapperboard className="h-4 w-4 text-primary" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold tracking-tight text-[--text-primary]">我的漫剧项目</h2>
            {allProjects.length > 0 && <p className="text-xs text-[--text-muted]">{allProjects.length} 个项目</p>}
          </div>
        </div>
      </div>

      <ClientProjectWizard />

      {allProjects.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[--border-subtle] bg-white py-16">
          <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-lg bg-primary/10">
            <Clapperboard className="h-7 w-7 text-primary" />
          </div>
          <h3 className="font-display text-lg font-semibold text-[--text-primary]">从一份剧本开始</h3>
          <p className="mt-2 max-w-sm text-center text-sm text-[--text-secondary]">使用上方创建项目向导，选择套餐后即可上传剧本并开始制作。</p>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[--text-primary]">最近项目</h3>
            {allProjects[0] && (
              <Link href={`/${locale}/project/${allProjects[0].id}/client`} className="text-xs font-medium text-primary hover:underline">
                继续最近项目
              </Link>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {allProjects.map((project) => (
              <ProjectCard
                key={project.id}
                id={project.id}
                title={project.title}
                status={project.status}
                createdAt={project.createdAt.toISOString()}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
