import archiver from "archiver";
import fs from "node:fs";
import path from "node:path";
import { isAdminRequest } from "@/lib/auth/role";
import { formatCreditsFromCents } from "@/lib/billing/credits";
import { getUserIdFromRequest } from "@/lib/get-user-id";
import { loadProjectDeliveryManifest } from "@/lib/delivery/project-delivery";

function safeFileName(value: string): string {
  return (value || "project").replace(/[^a-zA-Z0-9\u4e00-\u9fff_-]/g, "_");
}

function yuan(cents: number): string {
  return `¥${(cents / 100).toFixed(2)}`;
}

function buildClientReport(manifest: NonNullable<Awaited<ReturnType<typeof loadProjectDeliveryManifest>>>): string {
  const lines = [
    `项目：${manifest.project.title}`,
    `交付状态：${manifest.summary.exportReady ? "可交付" : "制作中"}`,
    `分集：${manifest.summary.deliverableEpisodes}/${manifest.summary.totalEpisodes}`,
    `镜头：${manifest.summary.readyVideos}/${manifest.summary.totalShots}`,
    `对白配音：${manifest.summary.voicedDialogueCount}/${manifest.summary.dialogueCount}`,
    `预计消耗积分：${formatCreditsFromCents(manifest.quote.estimatedRealSpendCents)}`,
    `建议交付积分：${formatCreditsFromCents(manifest.quote.suggestedQuoteCents)}`,
    "",
    "交付检查：",
    ...manifest.checklist.map((item) => `- ${item.passed ? "通过" : "待处理"}｜${item.label}：${item.detail}`),
    "",
    "分集明细：",
    ...manifest.episodes.map((episode) => [
      `EP.${episode.sequence} ${episode.title}`,
      `  状态：${episode.deliveryStatus}`,
      `  进度：${episode.progressPercent}%`,
      `  镜头：${episode.videoReadyCount}/${episode.shotCount}`,
      `  素材：${episode.readyAssetCount}/${episode.assetCount}`,
      `  下一步：${episode.nextAction}`,
    ].join("\n")),
  ];
  return `${lines.join("\n")}\n`;
}

function buildAdminCostReport(manifest: NonNullable<Awaited<ReturnType<typeof loadProjectDeliveryManifest>>>): string {
  const lines = [
    `项目：${manifest.project.title}`,
    `建议报价：${yuan(manifest.quote.suggestedQuoteCents)}`,
    `预计真实成本：${yuan(manifest.quote.estimatedRealSpendCents)}`,
    `最低报价线：${yuan(manifest.quote.minimumQuoteCents)}`,
    `预计毛利：${yuan(manifest.quote.expectedGrossProfitCents)}`,
    `预计毛利率：${manifest.quote.expectedGrossMarginPercent}%`,
    "",
    "成本假设：",
    ...manifest.quote.assumptions.map((item) => `- ${item}`),
  ];
  return `${lines.join("\n")}\n`;
}

function buildClientManifest(manifest: NonNullable<Awaited<ReturnType<typeof loadProjectDeliveryManifest>>>) {
  const { quote, ...rest } = manifest;
  return {
    ...rest,
    credits: {
      estimatedUse: formatCreditsFromCents(quote.estimatedRealSpendCents),
      minimumDelivery: formatCreditsFromCents(quote.minimumQuoteCents),
      suggestedDelivery: formatCreditsFromCents(quote.suggestedQuoteCents),
      safetyPercent: quote.expectedGrossMarginPercent,
    },
  };
}

function addExistingFile(archive: archiver.Archiver, filePath: string | null, archiveName: string): boolean {
  if (!filePath) return false;
  const abs = path.resolve(filePath);
  if (!fs.existsSync(abs)) return false;
  archive.file(abs, { name: archiveName });
  return true;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: projectId } = await params;
  const userId = getUserIdFromRequest(request);
  const isAdmin = isAdminRequest(request);
  const manifest = await loadProjectDeliveryManifest(projectId, userId);
  if (!manifest) {
    return new Response("Project not found", { status: 404 });
  }

  const archive = archiver("zip", { zlib: { level: 5 } });
  const chunks: Uint8Array[] = [];
  archive.on("data", (chunk: Buffer) => chunks.push(chunk));

  archive.append(JSON.stringify(isAdmin ? manifest : buildClientManifest(manifest), null, 2), { name: "交付清单.json" });
  archive.append(buildClientReport(manifest), { name: "客户交付报告.txt" });
  if (isAdmin) {
    archive.append(buildAdminCostReport(manifest), { name: "管理员内部成本报告.txt" });
  }

  addExistingFile(archive, manifest.project.finalVideoUrl, "成片/项目总成片.mp4");
  for (const episode of manifest.episodes) {
    addExistingFile(
      archive,
      episode.finalVideoUrl,
      `成片/EP${String(episode.sequence).padStart(2, "0")}-${safeFileName(episode.title)}.mp4`,
    );
  }

  await archive.finalize();
  const buffer = Buffer.concat(chunks);
  const safeName = safeFileName(manifest.project.title);

  return new Response(buffer, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(`${safeName}-delivery.zip`)}"`,
    },
  });
}
