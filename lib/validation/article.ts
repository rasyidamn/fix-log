import { z } from "zod";

import {
  ARTICLE_CATEGORIES,
  ARTICLE_STATUSES,
  ARTICLE_TYPES,
  type ArticleType,
} from "@/lib/constants";
import { isDocEmpty, type TiptapDoc } from "@/lib/tiptap";

const tiptapDocSchema = z.custom<TiptapDoc>(
  (v) =>
    typeof v === "object" &&
    v !== null &&
    (v as { type?: unknown }).type === "doc" &&
    Array.isArray((v as { content?: unknown }).content),
  { error: "Format isi solusi tidak valid" },
);

const optionalText = z
  .string()
  .max(20_000, "Teks terlalu panjang (maks. 20.000 karakter)")
  .transform((s) => s.trim())
  .transform((s) => (s.length ? s : null))
  .nullable()
  .optional()
  .transform((s) => s ?? null);

export const articleInputSchema = z.object({
  id: z.uuid().optional(),
  title: z
    .string()
    .trim()
    .min(3, "Judul minimal 3 karakter")
    .max(200, "Judul maksimal 200 karakter"),
  type: z.enum(ARTICLE_TYPES, { error: "Pilih tipe artikel" }),
  category: z.enum(ARTICLE_CATEGORIES, { error: "Pilih kategori" }),
  symptoms: tiptapDocSchema,
  cause: tiptapDocSchema,
  failedAttempts: optionalText,
  solution: tiptapDocSchema,
  keywords: z
    .array(z.string().trim().toLowerCase().max(60, "Keyword maksimal 60 karakter"))
    .max(30, "Maksimal 30 keyword")
    .transform((list) => [...new Set(list.filter(Boolean))]),
});

export type ArticleInput = z.input<typeof articleInputSchema>;
export type ArticleData = z.output<typeof articleInputSchema>;

export const articleFiltersSchema = z.object({
  q: z.string().trim().max(200).optional().catch(undefined),
  type: z.enum(ARTICLE_TYPES).optional().catch(undefined),
  category: z.enum(ARTICLE_CATEGORIES).optional().catch(undefined),
  status: z.enum(ARTICLE_STATUSES).optional().catch(undefined),
});

/**
 * Aturan tambahan agar artikel boleh terbit. Draf boleh belum lengkap.
 * - Semua tipe: solusi/prosedur wajib diisi.
 * - Wiki: gejala dan penyebab juga wajib (SOP boleh kosong).
 */
export function publishIssues(data: {
  type: ArticleType;
  symptoms: TiptapDoc;
  cause: TiptapDoc;
  solution: TiptapDoc;
}): Record<string, string> {
  const issues: Record<string, string> = {};
  if (isDocEmpty(data.solution)) {
    issues.solution =
      data.type === "sop"
        ? "Langkah prosedur wajib diisi sebelum terbit"
        : "Solusi wajib diisi sebelum terbit";
  }
  if (data.type === "wiki") {
    if (isDocEmpty(data.symptoms)) issues.symptoms = "Gejala wajib diisi sebelum terbit";
    if (isDocEmpty(data.cause)) issues.cause = "Penyebab wajib diisi sebelum terbit";
  }
  return issues;
}

/** "printer, 0x11b , vpn" → ["printer", "0x11b", "vpn"] */
export function parseKeywords(text: string): string[] {
  return text
    .split(/[,\n]/)
    .map((k) => k.trim())
    .filter(Boolean);
}
