import { z } from "zod";

import { ARTICLE_CATEGORIES } from "@/lib/constants";
import { AIError } from "./errors";
import { SUMMARY_SYSTEM_PROMPT } from "./prompts";
import type { AIProvider, ChatMessage } from "./types";

const notBlank = (field: string) => (s: string) => s.trim().length > 0 || `${field} tidak boleh kosong`;

/**
 * Skema JSON rangkuman dari AI. Dipakai untuk structured output (provider API)
 * dan validasi hasil parse teks (claude-cli). Sengaja tanpa batas panjang/pola
 * agar kompatibel dengan semua penyedia; normalisasi dilakukan setelahnya.
 */
export const articleDraftSchema = z.object({
  title: z.string().refine(notBlank("title")).describe("Judul singkat dan deskriptif"),
  category: z.enum(ARTICLE_CATEGORIES).describe("Kategori artikel"),
  symptoms: z.string().refine(notBlank("symptoms")).describe("Gejala, termasuk pesan error persis"),
  cause: z.string().describe("Penyebab yang terkonfirmasi, atau 'Dugaan: …', atau string kosong"),
  solution: z.array(z.string()).describe("Langkah yang terbukti berhasil, berurutan"),
  failed_attempts: z.array(z.string()).describe("Langkah yang dicoba tetapi tidak berhasil"),
  keywords: z.array(z.string()).describe("Kata kunci pencarian, huruf kecil"),
});

export type ArticleDraftRaw = z.infer<typeof articleDraftSchema>;

export type ArticleDraft = {
  title: string;
  category: ArticleDraftRaw["category"];
  symptoms: string;
  cause: string;
  solutionSteps: string[];
  failedAttempts: string[];
  keywords: string[];
};

/** Hapus penomoran/poin di awal langkah ("1. ", "- ") karena akan dijadikan daftar bernomor. */
function cleanStep(step: string): string {
  return step.replace(/^\s*(?:\d+[.)]|[-*•])\s+/, "").trim();
}

export function normalizeDraft(raw: ArticleDraftRaw): ArticleDraft {
  return {
    title: raw.title.trim().replace(/\s+/g, " ").slice(0, 200),
    category: raw.category,
    symptoms: raw.symptoms.trim(),
    cause: raw.cause.trim(),
    solutionSteps: raw.solution.map(cleanStep).filter(Boolean),
    failedAttempts: raw.failed_attempts.map(cleanStep).filter(Boolean),
    keywords: [
      ...new Set(raw.keywords.map((k) => k.trim().toLowerCase().slice(0, 60)).filter(Boolean)),
    ].slice(0, 12),
  };
}

export function formatConversation(messages: ChatMessage[]): string {
  return messages
    .map((m) => `[${m.role === "user" ? "User" : "Asisten AI"}]\n${m.content}`)
    .join("\n\n---\n\n");
}

/**
 * Rangkum percakapan menjadi draf artikel. Hanya memakai interface AIProvider.
 * Bila jawaban AI tidak valid, coba ulang sekali dengan menyebutkan kesalahannya.
 */
export async function summarizeChat(
  ai: AIProvider,
  messages: ChatMessage[],
  /** Artikel yang sudah ada dengan isi mirip, agar judul draf baru menyebut penyebab pembedanya. */
  similar: { title: string; cause: string | null }[] = [],
): Promise<ArticleDraft> {
  const existing = similar.length
    ? "\n\nArtikel wiki yang SUDAH ADA dengan topik mirip (hanya untuk pembanding, jangan disalin):\n<artikel_mirip>\n" +
      similar.map((a) => `- ${a.title}${a.cause ? ` (penyebab: ${a.cause.slice(0, 300)})` : ""}`).join("\n") +
      "\n</artikel_mirip>"
    : "";
  const request =
    "Berikut percakapan troubleshooting yang sudah selesai:\n\n<percakapan>\n" +
    formatConversation(messages) +
    "\n</percakapan>" +
    existing +
    "\n\nRangkum percakapan di atas menjadi draf artikel wiki sesuai aturan. Balas HANYA dengan JSON.";

  let prompt: ChatMessage[] = [{ role: "user", content: request }];

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const raw = await ai.chatJSON(prompt, articleDraftSchema, SUMMARY_SYSTEM_PROMPT);
      return normalizeDraft(raw);
    } catch (err) {
      const invalid = err instanceof AIError && err.code === "invalid_output";
      if (!invalid) throw err;
      if (attempt === 1) {
        prompt = [
          {
            role: "user",
            content:
              `${request}\n\nCatatan: jawabanmu sebelumnya tidak valid (${err.detail ?? "format salah"}). ` +
              "Ulangi dan pastikan hanya berisi satu objek JSON valid dengan SEMUA field sesuai format.",
          },
        ];
        continue;
      }
      throw new AIError(
        "invalid_output",
        "AI dua kali mengembalikan rangkuman yang tidak sesuai format, sehingga draf tidak bisa dibuat. Coba lagi, atau gunakan model yang lebih kuat (AI_MODEL).",
        err.detail,
      );
    }
  }
  // Tidak tercapai: loop selalu return atau throw.
  throw new AIError("unknown", "Gagal merangkum percakapan.");
}
