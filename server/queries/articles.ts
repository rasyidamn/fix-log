import "server-only";

import { and, desc, eq, inArray, isNotNull, isNull, notInArray, or, sql, type SQL } from "drizzle-orm";
import { connection } from "next/server";
import { z } from "zod";

import type { ArticleCategory, ArticleStatus, ArticleType } from "@/lib/constants";
import { HIGHLIGHT_END, HIGHLIGHT_START } from "@/lib/search";
import { requireUser } from "@/server/auth/dal";
import { db, schema } from "@/server/db";

const { articles } = schema;

export type ArticleListItem = {
  id: string;
  title: string;
  type: ArticleType;
  category: ArticleCategory;
  status: ArticleStatus;
  /** Dibuat oleh AI dari chat. */
  fromAI: boolean;
  snippet: string;
  updatedAt: Date;
};

export type ArticleSearchParams = {
  q?: string;
  type?: ArticleType;
  category?: ArticleCategory;
  status?: ArticleStatus;
  limit?: number;
};

/**
 * Query full-text gabungan:
 *  - websearch 'simple'     → kata persis, mendukung "frasa" dan -pengecualian
 *  - websearch 'indonesian' → stemming (mengunci ≈ terkunci)
 *  - prefix 'simple'        → pencarian sebagian kata (print → printer)
 */
function buildTsQuery(q: string): SQL {
  const words = (q.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).slice(0, 10);
  const prefix = words.length ? words.map((w) => `${w}:*`).join(" & ") : null;
  return sql`(websearch_to_tsquery('simple', ${q}) || websearch_to_tsquery('indonesian', ${q})${
    prefix ? sql` || to_tsquery('simple', ${prefix})` : sql``
  })`;
}

export async function searchArticles(
  params: ArticleSearchParams,
): Promise<ArticleListItem[]> {
  await connection();
  await requireUser();

  const conditions: SQL[] = [isNull(articles.deletedAt)];
  if (params.type) conditions.push(eq(articles.type, params.type));
  if (params.category) conditions.push(eq(articles.category, params.category));
  if (params.status) conditions.push(eq(articles.status, params.status));

  const q = params.q?.trim();
  const limit = params.limit ?? 50;

  const base = {
    id: articles.id,
    title: articles.title,
    type: articles.type,
    category: articles.category,
    status: articles.status,
    fromAI: sql<boolean>`${articles.aiProvider} is not null`,
    updatedAt: articles.updatedAt,
  };

  if (!q) {
    return db
      .select({
        ...base,
        snippet: sql<string>`left(coalesce(nullif(${articles.symptoms}, ''), ${articles.solutionText}), 220)`,
      })
      .from(articles)
      .where(and(...conditions))
      .orderBy(desc(articles.updatedAt))
      .limit(limit);
  }

  const tsq = buildTsQuery(q);
  const headlineOptions = `MaxFragments=2, MaxWords=22, MinWords=8, FragmentDelimiter=" … ", StartSel=${HIGHLIGHT_START}, StopSel=${HIGHLIGHT_END}`;

  return db
    .select({
      ...base,
      snippet: sql<string>`ts_headline('simple', concat_ws(' — ', ${articles.symptoms}, ${articles.cause}, ${articles.solutionText}), ${tsq}, ${headlineOptions})`,
    })
    .from(articles)
    .where(and(...conditions, sql`${articles.searchVector} @@ ${tsq}`))
    .orderBy(
      desc(sql`ts_rank(${articles.searchVector}, ${tsq})`),
      desc(articles.updatedAt),
    )
    .limit(limit);
}

const uuidSchema = z.uuid();

/** Kata umum yang tidak membedakan kasus (Indonesia + Inggris), diabaikan saat mencari artikel mirip. */
const STOPWORDS = new Set(
  (
    "yang dan atau di ke dari untuk pada dengan dalam ini itu ada tidak bisa sudah belum masih juga saja " +
    "akan agar karena kalau jika bila saat setelah sebelum lalu kemudian sedang telah harus perlu mau ingin " +
    "apa apakah bagaimana kenapa mengapa kapan dimana siapa berapa saya kami kita anda dia mereka user " +
    "nya pak bu mas mbak tolong coba sudah tapi tetapi namun jadi sama lagi hanya semua setiap beberapa " +
    "the and for with from that this not can was are has have when what how why"
  ).split(" "),
);

/** Skor minimal relatif terhadap hasil terbaik. */
const MIN_RELATIVE_SCORE = 0.3;

/** Kata kunci dari teks bebas: huruf/angka, ≥3 karakter, tanpa kata umum, unik. */
export function keywordsOf(text: string, max = 20): string[] {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return [...new Set(words.filter((w) => w.length >= 3 && !STOPWORDS.has(w)))].slice(0, max);
}

export type SimilarArticle = {
  id: string;
  title: string;
  type: ArticleType;
  category: ArticleCategory;
  status: ArticleStatus;
  symptoms: string | null;
  cause: string | null;
  solutionText: string;
  /** Jumlah kata kunci teks yang ditemukan di artikel. */
  matched: number;
  score: number;
};

/**
 * Artikel yang mirip dengan teks bebas (pesan chat, isi draf). Beda dengan searchArticles
 * (semua kata wajib ada), di sini cukup sebagian kata cocok (OR), diurutkan menurut ts_rank.
 * Minimal 2 kata harus cocok, dan skornya tidak jauh di bawah hasil terbaik.
 */
export async function findSimilarArticles(opts: {
  text: string;
  excludeIds?: string[];
  publishedOnly?: boolean;
  limit?: number;
}): Promise<SimilarArticle[]> {
  // Tanpa connection(): juga dipanggil dari dalam stream chat (di luar scope request).
  const words = keywordsOf(opts.text);
  if (!words.length) return [];
  const minMatched = Math.min(2, words.length);

  const anyWord = sql`(to_tsquery('simple', ${words.join(" | ")}) || to_tsquery('indonesian', ${words.join(" | ")}))`;
  const wordList = sql.join(
    words.map((w) => sql`${w}`),
    sql`, `,
  );
  const matched = sql<number>`(select count(*)::int from unnest(array[${wordList}]::text[]) as w(word)
    where ${articles.searchVector} @@ (plainto_tsquery('simple', w.word) || plainto_tsquery('indonesian', w.word)))`;
  const score = sql<number>`ts_rank(${articles.searchVector}, ${anyWord})`;

  const conditions: SQL[] = [isNull(articles.deletedAt), sql`${articles.searchVector} @@ ${anyWord}`];
  if (opts.publishedOnly) conditions.push(eq(articles.status, "published"));
  const exclude = (opts.excludeIds ?? []).filter((id) => uuidSchema.safeParse(id).success);
  if (exclude.length) conditions.push(notInArray(articles.id, exclude));

  const rows = await db
    .select({
      id: articles.id,
      title: articles.title,
      type: articles.type,
      category: articles.category,
      status: articles.status,
      symptoms: articles.symptoms,
      cause: articles.cause,
      solutionText: articles.solutionText,
      matched,
      score,
    })
    .from(articles)
    .where(and(...conditions))
    .orderBy(desc(score))
    .limit(opts.limit ?? 5);
  // Buang hasil yang jauh di bawah hasil terbaik (cocok hanya karena kata umum seperti "install").
  const best = rows[0]?.score ?? 0;
  return rows.filter((r) => r.matched >= minMatched && r.score >= best * MIN_RELATIVE_SCORE);
}

export async function getArticle(id: string, opts: { includeDeleted?: boolean } = {}) {
  await connection();
  await requireUser();
  if (!uuidSchema.safeParse(id).success) return null;

  const row = await db.query.articles.findFirst({
    where: opts.includeDeleted
      ? eq(articles.id, id)
      : and(eq(articles.id, id), isNull(articles.deletedAt)),
    columns: { searchVector: false },
    with: {
      sourceChat: { columns: { id: true, title: true, deletedAt: true, authorId: true } },
      author: { columns: { name: true } },
      updater: { columns: { name: true } },
    },
  });
  return row ?? null;
}

export type ArticleDetail = NonNullable<Awaited<ReturnType<typeof getArticle>>>;

export async function listTrashedArticles() {
  await connection();
  await requireUser();
  return db
    .select({
      id: articles.id,
      title: articles.title,
      type: articles.type,
      category: articles.category,
      status: articles.status,
      deletedAt: articles.deletedAt,
    })
    .from(articles)
    .where(isNotNull(articles.deletedAt))
    .orderBy(desc(articles.deletedAt));
}

export type RelatedArticle = {
  id: string;
  title: string;
  type: ArticleType;
  status: ArticleStatus;
  cause: string | null;
};

/** Artikel yang ditautkan dengan artikel ini (dua arah), tidak termasuk yang di Sampah. */
export async function getRelatedArticles(id: string): Promise<RelatedArticle[]> {
  await connection();
  await requireUser();
  if (!uuidSchema.safeParse(id).success) return [];
  const { articleLinks } = schema;
  const links = await db
    .select({ a: articleLinks.articleA, b: articleLinks.articleB })
    .from(articleLinks)
    .where(or(eq(articleLinks.articleA, id), eq(articleLinks.articleB, id)));
  const otherIds = links.map((l) => (l.a === id ? l.b : l.a));
  if (!otherIds.length) return [];
  return db
    .select({
      id: articles.id,
      title: articles.title,
      type: articles.type,
      status: articles.status,
      cause: articles.cause,
    })
    .from(articles)
    .where(and(inArray(articles.id, otherIds), isNull(articles.deletedAt)))
    .orderBy(desc(articles.status), articles.title);
}
