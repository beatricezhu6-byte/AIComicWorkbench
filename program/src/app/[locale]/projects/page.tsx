import { db } from "@/lib/db";
import { projects } from "@/lib/db/schema";
import { USER_ID_COOKIE } from "@/lib/auth/role";
import { desc, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { ClientProjectWizard } from "@/components/client-project-wizard";
import { ProjectCard } from "@/components/project-card";

export default async function ProjectsPage() {
  const userId = (await cookies()).get(USER_ID_COOKIE)?.value ?? "";
  const allProjects = userId ? await db.select().from(projects).where(eq(projects.userId, userId)).orderBy(desc(projects.createdAt)) : [];
  return <div className="mx-auto max-w-7xl space-y-6"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">项目管理</p><h1 className="mt-2 font-display text-2xl font-bold text-[--text-primary]">我的项目</h1><p className="mt-1 text-sm text-[--text-secondary]">管理剧本、分集、素材和成片交付。</p></div><ClientProjectWizard />{allProjects.length === 0 ? <div className="rounded-xl border border-dashed border-[--border-subtle] bg-white p-12 text-center text-sm text-[--text-muted]">还没有项目，先创建一个项目开始制作。</div> : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{allProjects.map((project) => <ProjectCard key={project.id} id={project.id} title={project.title} status={project.status} createdAt={project.createdAt.toISOString()} />)}</div>}</div>;
}
