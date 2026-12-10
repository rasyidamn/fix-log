"use server";

import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { fail, ok, type ActionResult } from "@/lib/action-result";
import { docOrNull, docToText } from "@/lib/tiptap";
import { articleInputSchema, publishIssues } from "@/lib/validation/article";
import { requireAdmin, requireUser } from "@/server/auth/dal";
import { db, schema } from "@/server/db";
import {
  findSimilarArticles,
  getRelatedArticles,
  searchArticles,
  type RelatedArticle,
} from "@/server/queries/articles";

const { articles, articleLinks } = schema;
const idSchema = z.uuid();

function revalidateAll() {
  // Data tidak di-cache di server; ini membersihkan halaman yang sudah di-prefetch di browser.
  revalidatePath("/", "layout");
}

/**
 * Simpan artikel baru atau perubahan artikel.
 * - intent "save": status tetap (artikel baru = draf).
 * - intent "publish": simpan lalu terbitkan.
 * Artikel yang (akan) berstatus terbit harus lolos aturan publishIssues().
 */
export async function saveArticle(
  raw: unknown,
  intent: "save" | "publish",
): Promise<ActionResult<{ id: string }>> {
  const me = await requireUser();
  const parsed = articleInputSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      fieldErrors[key] ??= issue.message;
    }
    return fail("Periksa kembali isian yang ditandai.", fieldErrors);
  }
  const { id, ...data } = parsed.data;

  const existing = id
    ? await db.query.articles.findFirst({
        where: and(eq(articles.id, id), isNull(articles.deletedAt)),
        columns: { status: true, publishedAt: true, publishedBy: true },
      })
    : undefined;
  if (id && !existing) return fail("Artikel tidak ditemukan atau sudah dipindahkan ke Sampah.");

  const status = intent === "publish" ? "published" : (existing?.status ?? "draft");
  if (status === "published") {
    const issues = publishIssues(data);
    if (Object.keys(issues).length) {
      return fail("Artikel belum lengkap untuk diterbitkan.", issues);
    }
  }

  const { symptoms, cause, ...rest } = data;
  const symptomsDoc = docOrNull(symptoms);
  const causeDoc = docOrNull(cause);
  const values = {
    ...rest,
    symptomsDoc,
    causeDoc,
    symptoms: symptomsDoc ? docToText(symptomsDoc) : null,
    cause: causeDoc ? docToText(causeDoc) : null,
    solutionText: docToText(data.solution),
    status,
    publishedAt:
      status === "published" ? (existing?.publishedAt ?? new Date()) : null,
    publishedBy: status === "published" ? (existing?.publishedAt ? existing.publishedBy : me.id) : null,
    updatedBy: me.id,
  } as const;

  let savedId: string;
  if (id) {
    await db.update(articles).set(values).where(eq(articles.id, id));
    savedId = id;
  } else {
    const [row] = await db.insert(articles).values({ ...values, authorId: me.id }).returning({ id: articles.id });
    savedId = row.id;
  }

  revalidateAll();
  return ok({ id: savedId });
}

export async function unpublishArticle(id: string): Promise<ActionResult> {
  const me = await requireUser();
  if (!idSchema.safeParse(id).success) return fail("ID artikel tidak valid.");
  const res = await db
    .update(articles)
    .set({ status: "draft", publishedAt: null, publishedBy: null, updatedBy: me.id })
    .where(and(eq(articles.id, id), isNull(articles.deletedAt)))
    .returning({ id: articles.id });
  if (!res.length) return fail("Artikel tidak ditemukan.");
  revalidateAll();
  return ok(undefined);
}

export async function moveArticleToTrash(id: string): Promise<ActionResult> {
  const me = await requireUser();
  if (!idSchema.safeParse(id).success) return fail("ID artikel tidak valid.");
  const res = await db
    .update(articles)
    .set({ deletedAt: new Date(), updatedBy: me.id })
    .where(and(eq(articles.id, id), isNull(articles.deletedAt)))
    .returning({ id: articles.id });
  if (!res.length) return fail("Artikel tidak ditemukan.");
  revalidateAll();
  return ok(undefined);
}

export async function restoreArticle(id: string): Promise<ActionResult> {
  const me = await requireUser();
  if (!idSchema.safeParse(id).success) return fail("ID artikel tidak valid.");
  const res = await db
    .update(articles)
    .set({ deletedAt: null, updatedBy: me.id })
    .where(and(eq(articles.id, id), isNotNull(articles.deletedAt)))
    .returning({ id: articles.id });
  if (!res.length) return fail("Artikel tidak ada di Sampah.");
  revalidateAll();
  return ok(undefined);
}

/** Hapus permanen. Hanya untuk artikel yang sudah ada di Sampah. */
export async function deleteArticlePermanently(id: string): Promise<ActionResult> {
  await requireAdmin();
  if (!idSchema.safeParse(id).success) return fail("ID artikel tidak valid.");
  const res = await db
    .delete(articles)
    .where(and(eq(articles.id, id), isNotNull(articles.deletedAt)))
    .returning({ id: articles.id });
  if (!res.length) return fail("Hanya artikel di Sampah yang bisa dihapus permanen.");
  revalidateAll();
  return ok(undefined);
}

/** Pasangan tautan dalam urutan yang disimpan di DB (article_a < article_b). */
function linkPair(a: string, b: string) {
  return a < b ? { articleA: a, articleB: b } : { articleA: b, articleB: a };
}

async function bothArticlesExist(a: string, b: string): Promise<boolean> {
  const rows = await db.query.articles.findMany({
    where: and(inArray(articles.id, [a, b]), isNull(articles.deletedAt)),
    columns: { id: true },
  });
  return rows.length === 2;
}

/** Tautkan dua artikel sebagai "Artikel terkait" (dua arah). */
export async function linkArticles(a: string, b: string): Promise<ActionResult> {
  await requireUser();
  if (!idSchema.safeParse(a).success || !idSchema.safeParse(b).success) return fail("ID artikel tidak valid.");
  if (a === b) return fail("Artikel tidak bisa ditautkan dengan dirinya sendiri.");
  if (!(await bothArticlesExist(a, b))) return fail("Artikel tidak ditemukan atau sudah dipindahkan ke Sampah.");
  await db.insert(articleLinks).values(linkPair(a, b)).onConflictDoNothing();
  revalidateAll();
  return ok(undefined);
}

/** Lepas tautan "Artikel terkait". */
export async function unlinkArticles(a: string, b: string): Promise<ActionResult> {
  await requireUser();
  if (!idSchema.safeParse(a).success || !idSchema.safeParse(b).success) return fail("ID artikel tidak valid.");
  const { articleA, articleB } = linkPair(a, b);
  await db
    .delete(articleLinks)
    .where(and(eq(articleLinks.articleA, articleA), eq(articleLinks.articleB, articleB)));
  revalidateAll();
  return ok(undefined);
}

export type RelatedSuggestion = Omit<RelatedArticle, "cause"> & { snippet: string };

/**
 * Kandidat "Artikel terkait" untuk artikel `id`: tanpa `q` → artikel yang mirip isinya;
 * dengan `q` → hasil pencarian biasa. Artikel itu sendiri dan yang sudah ditautkan tidak ikut.
 */
export async function suggestRelated(
  id: string,
  q?: string,
): Promise<ActionResult<{ items: RelatedSuggestion[] }>> {
  await requireUser();
  if (!idSchema.safeParse(id).success) return fail("ID artikel tidak valid.");
  const article = await db.query.articles.findFirst({
    where: and(eq(articles.id, id), isNull(articles.deletedAt)),
    columns: { title: true, symptoms: true, cause: true, keywords: true },
  });
  if (!article) return fail("Artikel tidak ditemukan atau sudah dipindahkan ke Sampah.");

  const linked = new Set((await getRelatedArticles(id)).map((r) => r.id));
  const skip = (itemId: string) => itemId === id || linked.has(itemId);
  const query = q?.trim().slice(0, 200);

  let items: RelatedSuggestion[];
  if (query) {
    const found = await searchArticles({ q: query, limit: 10 });
    items = found
      .filter((a) => !skip(a.id))
      .map((a) => ({ id: a.id, title: a.title, type: a.type, status: a.status, snippet: a.snippet }));
  } else {
    const text = [article.title, article.symptoms, article.cause, article.keywords.join(" ")].filter(Boolean).join("\n");
    const found = await findSimilarArticles({ text, excludeIds: [id, ...linked], limit: 5 });
    items = found.map((a) => ({
      id: a.id,
      title: a.title,
      type: a.type,
      status: a.status,
      snippet: (a.cause || a.symptoms || "").slice(0, 200),
    }));
  }
  return ok({ items: items.slice(0, 8) });
}
