"use server";

import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { fail, ok, type ActionResult } from "@/lib/action-result";
import { AIError, getAI, logAIError, type AIProvider } from "@/lib/ai";
import { reviseArticle, type ArticleAssistContext, type ArticleRevision } from "@/lib/ai/article-assist";
import { formatConversation } from "@/lib/ai/summarize";
import { imagePlaceholder } from "@/lib/attachments";
import { ARTICLE_CATEGORIES, ARTICLE_TYPES } from "@/lib/constants";
import { chatAccess } from "@/server/auth/access";
import { requireUser, type SessionUser } from "@/server/auth/dal";
import { db, schema } from "@/server/db";
import { getRelatedArticles } from "@/server/queries/articles";

const { articles, messages } = schema;

/** Batas teks percakapan asal yang dikirim ke AI (bagian akhir yang dipakai). */
const MAX_CHAT_CHARS = 12_000;

const longText = z.string().max(20_000, "Isi artikel terlalu panjang untuk Asisten AI.");

const inputSchema = z.object({
  articleId: z.uuid().optional(),
  instruction: z
    .string()
    .trim()
    .min(1, "Tulis instruksi untuk Asisten AI.")
    .max(2000, "Instruksi terlalu panjang (maks. 2.000 karakter)."),
  current: z.object({
    title: z.string().max(200),
    type: z.enum(ARTICLE_TYPES),
    category: z.enum([...ARTICLE_CATEGORIES, ""]),
    symptoms: longText,
    cause: longText,
    solution: longText,
    failedAttempts: longText,
    keywords: z.array(z.string().max(60)).max(30),
  }),
});

async function loadContext(articleId: string, me: SessionUser): Promise<ArticleAssistContext> {
  const article = await db.query.articles.findFirst({
    where: and(eq(articles.id, articleId), isNull(articles.deletedAt)),
    columns: { sourceChatId: true },
  });
  if (!article) return {};

  let sourceChat: string | null = null;
  // Chat asal hanya dibaca bila user boleh membuka chat itu (chat bersifat pribadi).
  const chatAllowed = article.sourceChatId
    ? await db.query.chats.findFirst({
        where: and(eq(schema.chats.id, article.sourceChatId), chatAccess(me)),
        columns: { id: true },
      })
    : null;
  if (article.sourceChatId && chatAllowed) {
    const history = await db.query.messages.findMany({
      where: eq(messages.chatId, article.sourceChatId),
      orderBy: [asc(messages.createdAt)],
      with: { attachments: { columns: { id: true } } },
    });
    if (history.length) {
      sourceChat = formatConversation(
        history.map((m) => ({
          role: m.role,
          content: [m.content, imagePlaceholder(m.attachments.length)].filter(Boolean).join("\n\n"),
        })),
      ).slice(-MAX_CHAT_CHARS);
    }
  }

  const related = (await getRelatedArticles(articleId)).map((r) => ({ title: r.title, cause: r.cause }));
  return { sourceChat, related };
}

/**
 * Asisten AI di editor artikel: usulan revisi sesuai instruksi. Tidak menyimpan apa pun;
 * user meninjau, menerapkan di form, lalu menyimpan sendiri.
 */
export async function assistArticle(raw: unknown): Promise<ActionResult<ArticleRevision>> {
  const me = await requireUser();
  const parsed = inputSchema.safeParse(raw);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Permintaan tidak valid.");
  const { articleId, instruction, current } = parsed.data;

  let ai: AIProvider | null = null;
  try {
    const context = articleId ? await loadContext(articleId, me) : {};
    ai = getAI();
    return ok(await reviseArticle(ai, instruction, current, context));
  } catch (err) {
    const aiErr =
      err instanceof AIError
        ? err
        : new AIError("unknown", "Terjadi kesalahan tak terduga saat menghubungi Asisten AI.", String(err));
    logAIError(aiErr, { provider: ai?.name ?? "-", model: ai?.model }, "asisten artikel");
    return fail(aiErr.message);
  }
}
