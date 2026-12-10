import { z } from "zod";

import { ARTICLE_CATEGORIES, type ArticleCategory, type ArticleType } from "@/lib/constants";
import { AIError } from "./errors";
import { ARTICLE_ASSIST_SYSTEM_PROMPT } from "./prompts";
import type { AIProvider } from "./types";

/** Isi form artikel saat ini; gejala, penyebab, dan solusi dalam Markdown. */
export type ArticleAssistInput = {
  title: string;
  type: ArticleType;
  category: ArticleCategory | "";
  symptoms: string;
  cause: string;
  solution: string;
  failedAttempts: string;
  keywords: string[];
};

export type ArticleAssistContext = {
  /** Percakapan asal (sudah diformat), bila artikel dibuat dari chat. */
  sourceChat?: string | null;
  /** Artikel yang ditautkan sebagai "Artikel terkait". */
  related?: { title: string; cause: string | null }[];
};

/** Field yang boleh diubah AI. */
export type ArticleChanges = Partial<{
  title: string;
  category: ArticleCategory;
  symptoms: string;
  cause: string;
  solution: string;
  failedAttempts: string;
  keywords: string[];
}>;

export type ArticleRevision = { notes: string; changes: ArticleChanges };

/**
 * Skema jawaban AI. Semua field wajib ada (kompatibel dengan structured output semua
 * penyedia); string kosong / array kosong berarti "tidak diubah".
 */
export const articleRevisionSchema = z.object({
  notes: z.string().describe("Ringkasan perubahan, atau temuan bila tidak ada yang diubah"),
  title: z.string().describe("Judul baru, atau string kosong bila tidak diubah"),
  category: z.string().describe("Kategori baru, atau string kosong bila tidak diubah"),
  symptoms: z.string().describe("Gejala baru (Markdown), atau string kosong bila tidak diubah"),
  cause: z.string().describe("Penyebab baru (Markdown), atau string kosong bila tidak diubah"),
  solution: z.string().describe("Solusi baru (Markdown), atau string kosong bila tidak diubah"),
  failed_attempts: z.string().describe("Daftar 'sudah dicoba' baru, atau string kosong bila tidak diubah"),
  keywords: z.array(z.string()).describe("Daftar keywords baru, atau array kosong bila tidak diubah"),
});

const same = (a: string, b: string) => a.replace(/\s+/g, " ").trim() === b.replace(/\s+/g, " ").trim();

/** Ambil hanya field yang benar-benar berubah dan valid. */
export function toRevision(raw: z.infer<typeof articleRevisionSchema>, current: ArticleAssistInput): ArticleRevision {
  const changes: ArticleChanges = {};
  const text = (next: string, prev: string) => {
    const t = next.trim();
    return t && !same(t, prev) ? t : undefined;
  };

  const title = text(raw.title.replace(/\s+/g, " ").slice(0, 200), current.title);
  if (title) changes.title = title;
  const category = raw.category.trim().toLowerCase();
  if ((ARTICLE_CATEGORIES as readonly string[]).includes(category) && category !== current.category) {
    changes.category = category as ArticleCategory;
  }
  const symptoms = text(raw.symptoms, current.symptoms);
  if (symptoms) changes.symptoms = symptoms;
  const cause = text(raw.cause, current.cause);
  if (cause) changes.cause = cause;
  const solution = text(raw.solution, current.solution);
  if (solution) changes.solution = solution;
  const failed = text(raw.failed_attempts, current.failedAttempts);
  if (failed) changes.failedAttempts = failed;
  const keywords = [...new Set(raw.keywords.map((k) => k.trim().toLowerCase().slice(0, 60)).filter(Boolean))].slice(0, 30);
  if (keywords.length && keywords.join(",") !== current.keywords.join(",")) changes.keywords = keywords;

  return { notes: raw.notes.trim(), changes };
}

function articleBlock(a: ArticleAssistInput): string {
  const field = (tag: string, value: string) => `<${tag}>\n${value.trim() || "(kosong)"}\n</${tag}>`;
  return [
    field("judul", a.title),
    field("tipe", a.type === "sop" ? "SOP (prosedur standar)" : "Wiki (solusi kasus)"),
    field("kategori", a.category),
    field("gejala", a.symptoms),
    field("penyebab", a.cause),
    field(a.type === "sop" ? "langkah_prosedur" : "solusi", a.solution),
    field("sudah_dicoba", a.failedAttempts),
    field("keywords", a.keywords.join(", ")),
  ].join("\n");
}

/** Minta AI merevisi artikel sesuai instruksi. Hanya mengusulkan; tidak menyimpan apa pun. */
export async function reviseArticle(
  ai: AIProvider,
  instruction: string,
  article: ArticleAssistInput,
  context: ArticleAssistContext = {},
): Promise<ArticleRevision> {
  const parts = [`<artikel>\n${articleBlock(article)}\n</artikel>`];
  if (context.sourceChat) {
    parts.push(`Percakapan asal artikel ini (sumber fakta tambahan):\n<percakapan_asal>\n${context.sourceChat}\n</percakapan_asal>`);
  }
  if (context.related?.length) {
    parts.push(
      "Artikel terkait (gejala serupa, penyebab bisa berbeda; jangan disalin):\n<artikel_terkait>\n" +
        context.related.map((r) => `- ${r.title}${r.cause ? ` (penyebab: ${r.cause.slice(0, 300)})` : ""}`).join("\n") +
        "\n</artikel_terkait>",
    );
  }
  parts.push(`Instruksi editor:\n<instruksi>\n${instruction.trim()}\n</instruksi>\n\nBalas HANYA dengan JSON.`);

  const raw = await ai.chatJSON([{ role: "user", content: parts.join("\n\n") }], articleRevisionSchema, ARTICLE_ASSIST_SYSTEM_PROMPT);
  const revision = toRevision(raw, article);
  if (!revision.notes && !Object.keys(revision.changes).length) {
    throw new AIError("invalid_output", "AI tidak memberikan usulan apa pun. Coba perjelas instruksinya.", "Revisi kosong");
  }
  return revision;
}
