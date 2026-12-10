"use server";

import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { fail, ok, type ActionResult } from "@/lib/action-result";
import { AIError, getAI, logAIError, type AIProvider } from "@/lib/ai";
import { summarizeChat } from "@/lib/ai/summarize";
import { imagePlaceholder } from "@/lib/attachments";
import { docToText, stepsToDoc, textToDoc } from "@/lib/tiptap";
import { chatAccess } from "@/server/auth/access";
import { requireUser } from "@/server/auth/dal";
import { db, schema } from "@/server/db";
import { findSimilarArticles } from "@/server/queries/articles";

const { articles, chats, messages } = schema;

/**
 * "Jadikan Dokumentasi":
 *  1. Tandai chat sebagai selesai (resolved).
 *  2. Bila chat sudah punya draf/artikel dan tidak diminta membuat ulang → kembalikan yang ada.
 *  3. Minta AI merangkum percakapan (JSON tervalidasi Zod, coba ulang sekali bila tidak valid).
 *  4. Simpan sebagai artikel DRAFT (tidak pernah langsung terbit) → user me-review di halaman edit.
 */
export async function makeDocumentation(
  chatId: string,
  opts: { regenerate?: boolean } = {},
): Promise<ActionResult<{ articleId: string; existing: boolean }>> {
  const me = await requireUser();
  if (!z.uuid().safeParse(chatId).success) return fail("ID chat tidak valid.");

  const chat = await db.query.chats.findFirst({
    where: and(eq(chats.id, chatId), isNull(chats.deletedAt), chatAccess(me)),
    columns: { id: true, status: true },
  });
  if (!chat) return fail("Chat tidak ditemukan atau sudah dipindahkan ke Sampah.");

  const history = await db.query.messages.findMany({
    where: eq(messages.chatId, chatId),
    orderBy: [asc(messages.createdAt)],
    // Ringkasan hanya teks: gambar cukup ditandai jumlahnya.
    with: { attachments: { columns: { id: true } } },
  });
  if (!history.some((m) => m.role === "assistant")) {
    return fail("Percakapan belum berisi jawaban AI, belum ada yang bisa dirangkum.");
  }

  if (chat.status !== "resolved") {
    await db.update(chats).set({ status: "resolved", resolvedAt: new Date() }).where(eq(chats.id, chatId));
  }

  const linked = await db.query.articles.findFirst({
    where: and(eq(articles.sourceChatId, chatId), isNull(articles.deletedAt)),
    columns: { id: true, status: true },
    orderBy: [desc(articles.createdAt)],
  });
  if (linked && (!opts.regenerate || linked.status === "published")) {
    revalidatePath("/", "layout");
    return ok({ articleId: linked.id, existing: true });
  }

  // Artikel lain yang mirip: dipakai AI untuk membedakan judul. Gagal mencari ≠ gagal merangkum.
  const userText = history
    .filter((m) => m.role === "user")
    .map((m) => m.content)
    .join("\n")
    .slice(-2000);
  const similar = await findSimilarArticles({
    text: userText,
    excludeIds: linked ? [linked.id] : [],
    limit: 3,
  }).catch(() => []);

  let ai: AIProvider | null = null;
  let draft;
  try {
    ai = getAI();
    draft = await summarizeChat(
      ai,
      history.map((m) => ({
        role: m.role,
        content: [m.content, imagePlaceholder(m.attachments.length)].filter(Boolean).join("\n\n"),
      })),
      similar,
    );
  } catch (err) {
    const aiErr =
      err instanceof AIError
        ? err
        : new AIError("unknown", "Terjadi kesalahan tak terduga saat merangkum percakapan.", String(err));
    logAIError(aiErr, { provider: ai?.name ?? "-", model: ai?.model }, "rangkum chat");
    revalidatePath("/", "layout");
    return fail(aiErr.message);
  }

  const solution = stepsToDoc(draft.solutionSteps);
  const values = {
    title: draft.title,
    type: "wiki" as const,
    category: draft.category,
    symptoms: draft.symptoms || null,
    cause: draft.cause || null,
    symptomsDoc: draft.symptoms ? textToDoc(draft.symptoms) : null,
    causeDoc: draft.cause ? textToDoc(draft.cause) : null,
    solution,
    solutionText: docToText(solution),
    failedAttempts: draft.failedAttempts.length
      ? draft.failedAttempts.map((s) => `- ${s}`).join("\n")
      : null,
    keywords: draft.keywords,
    status: "draft" as const,
    publishedAt: null,
    sourceChatId: chatId,
    updatedBy: me.id,
    aiProvider: ai.name,
    aiModel: ai.model,
  };

  let articleId: string;
  if (linked) {
    // Buat ulang: timpa draf lama (hanya bila masih draf, dicek di atas).
    await db.update(articles).set(values).where(eq(articles.id, linked.id));
    articleId = linked.id;
  } else {
    const [row] = await db.insert(articles).values({ ...values, authorId: me.id }).returning({ id: articles.id });
    articleId = row.id;
  }

  revalidatePath("/", "layout");
  return ok({ articleId, existing: false });
}
