import { z } from "zod";

/**
 * Konfigurasi provider AI dari environment variable.
 * File ini sengaja tanpa "server-only" agar bisa dipakai instrumentation.ts saat startup.
 * Jangan pernah mengimpornya dari Client Component.
 */

export const AI_PROVIDERS = [
  "claude-cli",
  "anthropic",
  "openai",
  "gemini",
  "azure-openai",
  "openai-compatible",
] as const;

export type ProviderName = (typeof AI_PROVIDERS)[number];

export const PROVIDER_LABELS: Record<ProviderName, string> = {
  "claude-cli": "Claude Code CLI",
  anthropic: "Anthropic (Claude API)",
  openai: "OpenAI",
  gemini: "Google Gemini",
  "azure-openai": "Azure OpenAI",
  "openai-compatible": "Endpoint OpenAI-compatible",
};

/** Variabel env yang wajib diisi per provider. */
export const REQUIRED_ENV: Record<ProviderName, readonly string[]> = {
  "claude-cli": [],
  anthropic: ["ANTHROPIC_API_KEY", "AI_MODEL"],
  openai: ["OPENAI_API_KEY", "AI_MODEL"],
  gemini: ["GOOGLE_GENERATIVE_AI_API_KEY", "AI_MODEL"],
  "azure-openai": ["AZURE_OPENAI_API_KEY", "AZURE_OPENAI_RESOURCE_NAME", "AZURE_OPENAI_DEPLOYMENT"],
  "openai-compatible": ["OPENAI_COMPATIBLE_BASE_URL", "AI_MODEL"],
};

/** Nama env API key per provider (untuk pesan error). */
export const API_KEY_ENV: Partial<Record<ProviderName, string>> = {
  anthropic: "ANTHROPIC_API_KEY",
  openai: "OPENAI_API_KEY",
  gemini: "GOOGLE_GENERATIVE_AI_API_KEY",
  "azure-openai": "AZURE_OPENAI_API_KEY",
  "openai-compatible": "OPENAI_COMPATIBLE_API_KEY",
};

/** Semua env berisi rahasia: tidak diteruskan ke proses claude-cli dan disamarkan di log. */
export const SECRET_ENV = [
  "ANTHROPIC_API_KEY",
  "OPENAI_API_KEY",
  "GOOGLE_GENERATIVE_AI_API_KEY",
  "AZURE_OPENAI_API_KEY",
  "OPENAI_COMPATIBLE_API_KEY",
  "DATABASE_URL",
] as const;

// String kosong / spasi dianggap tidak diisi.
const optional = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() ? v.trim() : undefined));

const envSchema = z
  .object({
    AI_PROVIDER: z
      .string({ error: "AI_PROVIDER belum diisi" })
      .trim()
      .min(1, "AI_PROVIDER belum diisi")
      .pipe(
        z.enum(AI_PROVIDERS, {
          error: `AI_PROVIDER tidak dikenal. Pilihan: ${AI_PROVIDERS.join(", ")}`,
        }),
      ),
    AI_MODEL: optional,
    AI_TIMEOUT_MS: optional
      .transform((v) => v ?? "120000")
      .pipe(
        z.coerce
          .number<string>({ error: "AI_TIMEOUT_MS harus berupa angka (milidetik)" })
          .int("AI_TIMEOUT_MS harus bilangan bulat")
          .min(1000, "AI_TIMEOUT_MS minimal 1000 (1 detik)")
          .max(600_000, "AI_TIMEOUT_MS maksimal 600000 (10 menit)"),
      ),
    ANTHROPIC_API_KEY: optional,
    OPENAI_API_KEY: optional,
    GOOGLE_GENERATIVE_AI_API_KEY: optional,
    AZURE_OPENAI_API_KEY: optional,
    AZURE_OPENAI_RESOURCE_NAME: optional,
    AZURE_OPENAI_DEPLOYMENT: optional,
    OPENAI_COMPATIBLE_BASE_URL: optional.pipe(
      z
        .url({
          protocol: /^https?$/,
          error: "OPENAI_COMPATIBLE_BASE_URL harus berupa URL http(s), contoh: http://localhost:11434/v1",
        })
        .optional(),
    ),
    OPENAI_COMPATIBLE_API_KEY: optional,
  })
  .superRefine((env, ctx) => {
    const missing = REQUIRED_ENV[env.AI_PROVIDER].filter(
      (key) => !env[key as keyof typeof env],
    );
    if (missing.length) {
      ctx.addIssue({
        code: "custom",
        path: missing,
        message: `AI_PROVIDER=${env.AI_PROVIDER} membutuhkan variabel berikut, tetapi belum diisi: ${missing.join(", ")}`,
      });
    }
  });

type Env = z.output<typeof envSchema>;

type Base = { timeoutMs: number };
export type AIConfig =
  | (Base & { provider: "claude-cli"; model: string | null })
  | (Base & { provider: "anthropic" | "openai" | "gemini"; model: string; apiKey: string })
  | (Base & { provider: "azure-openai"; model: string; apiKey: string; resourceName: string })
  | (Base & {
      provider: "openai-compatible";
      model: string;
      baseURL: string;
      apiKey: string | null;
    });

export type AIConfigResult =
  | { ok: true; config: AIConfig }
  | { ok: false; provider: string | null; errors: string[] };

function toConfig(env: Env): AIConfig {
  const timeoutMs = env.AI_TIMEOUT_MS;
  // Semua field wajib sudah dicek di superRefine, jadi "!" aman di sini.
  switch (env.AI_PROVIDER) {
    case "claude-cli":
      return { provider: "claude-cli", model: env.AI_MODEL ?? null, timeoutMs };
    case "anthropic":
      return { provider: "anthropic", model: env.AI_MODEL!, apiKey: env.ANTHROPIC_API_KEY!, timeoutMs };
    case "openai":
      return { provider: "openai", model: env.AI_MODEL!, apiKey: env.OPENAI_API_KEY!, timeoutMs };
    case "gemini":
      return { provider: "gemini", model: env.AI_MODEL!, apiKey: env.GOOGLE_GENERATIVE_AI_API_KEY!, timeoutMs };
    case "azure-openai":
      return {
        provider: "azure-openai",
        // Untuk Azure, nama deployment dipakai sebagai nama model.
        model: env.AZURE_OPENAI_DEPLOYMENT!,
        apiKey: env.AZURE_OPENAI_API_KEY!,
        resourceName: env.AZURE_OPENAI_RESOURCE_NAME!,
        timeoutMs,
      };
    case "openai-compatible":
      return {
        provider: "openai-compatible",
        model: env.AI_MODEL!,
        baseURL: env.OPENAI_COMPATIBLE_BASE_URL!,
        apiKey: env.OPENAI_COMPATIBLE_API_KEY ?? null,
        timeoutMs,
      };
  }
}

export function readAIConfig(source: Record<string, string | undefined> = process.env): AIConfigResult {
  const parsed = envSchema.safeParse(source);
  if (parsed.success) return { ok: true, config: toConfig(parsed.data) };

  const errors = [...new Set(parsed.error.issues.map((i) => i.message))];
  const provider = source.AI_PROVIDER?.trim() || null;
  return { ok: false, provider, errors };
}
