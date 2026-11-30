import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { systemSettings } from "@/lib/db/schema";

export type ModelChannel = "text" | "image" | "video" | "tts";

export interface ModelApiConfig {
  channel: ModelChannel;
  enabled: boolean;
  provider: string;
  baseUrl: string;
  modelId: string;
  apiKey: string;
  secretKey: string;
  note: string;
}

export interface PublicModelApiConfig extends Omit<ModelApiConfig, "apiKey" | "secretKey"> {
  apiKeyMasked: string;
  secretKeyMasked: string;
  hasApiKey: boolean;
  hasSecretKey: boolean;
}

const CONFIG_KEY = "model_api_configs";

const DEFAULT_CONFIGS: ModelApiConfig[] = [
  {
    channel: "text",
    enabled: false,
    provider: "mock",
    baseUrl: "",
    modelId: "mock-text",
    apiKey: "",
    secretKey: "",
    note: "剧本解析、分集、角色提取、分镜生成",
  },
  {
    channel: "image",
    enabled: false,
    provider: "mock",
    baseUrl: "",
    modelId: "mock-image",
    apiKey: "",
    secretKey: "",
    note: "角色参考图、首尾帧、场景图",
  },
  {
    channel: "video",
    enabled: false,
    provider: "mock",
    baseUrl: "",
    modelId: "mock-video",
    apiKey: "",
    secretKey: "",
    note: "镜头视频生成，可接 Seedance / Wan 等视频模型",
  },
  {
    channel: "tts",
    enabled: false,
    provider: "mock",
    baseUrl: "",
    modelId: "mock-tts",
    apiKey: "",
    secretKey: "",
    note: "角色配音、旁白和音频轨道",
  },
];

export function maskSecret(value: string): string {
  if (!value) return "";
  if (value.length <= 8) return "****";
  return `${value.slice(0, 4)}****${value.slice(-4)}`;
}

function normalizeConfig(input: Partial<ModelApiConfig>, fallback: ModelApiConfig): ModelApiConfig {
  return {
    channel: fallback.channel,
    enabled: Boolean(input.enabled),
    provider: String(input.provider ?? fallback.provider ?? "mock").trim() || "mock",
    baseUrl: String(input.baseUrl ?? fallback.baseUrl ?? "").trim(),
    modelId: String(input.modelId ?? fallback.modelId ?? "").trim(),
    apiKey: String(input.apiKey ?? fallback.apiKey ?? "").trim(),
    secretKey: String(input.secretKey ?? fallback.secretKey ?? "").trim(),
    note: String(input.note ?? fallback.note ?? "").trim(),
  };
}

function parseStoredConfigs(value: string): ModelApiConfig[] {
  if (!value) return DEFAULT_CONFIGS;
  try {
    const parsed = JSON.parse(value) as Partial<ModelApiConfig>[];
    return DEFAULT_CONFIGS.map((fallback) => {
      const found = parsed.find((item) => item.channel === fallback.channel);
      return normalizeConfig(found ?? {}, fallback);
    });
  } catch {
    return DEFAULT_CONFIGS;
  }
}

export async function loadModelApiConfigs(): Promise<ModelApiConfig[]> {
  const row = await db.query.systemSettings.findFirst({
    where: eq(systemSettings.key, CONFIG_KEY),
  });
  return parseStoredConfigs(row?.value ?? "");
}

export function toPublicModelApiConfig(config: ModelApiConfig): PublicModelApiConfig {
  return {
    channel: config.channel,
    enabled: config.enabled,
    provider: config.provider,
    baseUrl: config.baseUrl,
    modelId: config.modelId,
    note: config.note,
    apiKeyMasked: maskSecret(config.apiKey),
    secretKeyMasked: maskSecret(config.secretKey),
    hasApiKey: Boolean(config.apiKey),
    hasSecretKey: Boolean(config.secretKey),
  };
}

export async function loadPublicModelApiConfigs(): Promise<PublicModelApiConfig[]> {
  const configs = await loadModelApiConfigs();
  return configs.map(toPublicModelApiConfig);
}

export async function saveModelApiConfigs(
  input: Array<Partial<ModelApiConfig> & { keepApiKey?: boolean; keepSecretKey?: boolean }>,
): Promise<PublicModelApiConfig[]> {
  const current = await loadModelApiConfigs();
  const next = DEFAULT_CONFIGS.map((fallback) => {
    const existing = current.find((item) => item.channel === fallback.channel) ?? fallback;
    const incoming = input.find((item) => item.channel === fallback.channel) ?? {};
    return normalizeConfig(
      {
        ...incoming,
        apiKey: incoming.keepApiKey ? existing.apiKey : incoming.apiKey ?? "",
        secretKey: incoming.keepSecretKey ? existing.secretKey : incoming.secretKey ?? "",
      },
      existing,
    );
  });

  const updatedAt = new Date();
  await db
    .insert(systemSettings)
    .values({
      key: CONFIG_KEY,
      value: JSON.stringify(next),
      updatedAt,
    })
    .onConflictDoUpdate({
      target: systemSettings.key,
      set: {
        value: JSON.stringify(next),
        updatedAt,
      },
    });

  return next.map(toPublicModelApiConfig);
}
