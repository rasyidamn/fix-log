"use server";

import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { fail, ok, type ActionResult } from "@/lib/action-result";
import { activeStreams } from "@/server/active-streams";
import { chatAccess } from "@/server/auth/access";
import { requireUser } from "@/server/auth/dal";
import { db, schema } from "@/server/db";

const { chats } = schema;
const idSchema = z.uuid();

/** Hentikan jawaban AI yang sedang dialirkan. Teks sejauh ini tetap disimpan oleh route stream. */
export async function stopReply(chatId: string): Promise<ActionResult> {
  const me = await requireUser();
  if (!idSchema.safeParse(chatId).success) return fail("ID chat tidak valid.");
  const chat = await db.query.chats.findFirst({ where: and(eq(chats.id, chatId), chatAccess(me)), columns: { id: true } });
  if (!chat) return fail("Chat tidak ditemukan.");
  const ctrl = activeStreams.get(chatId);
  if (!ctrl) return fail("Tidak ada jawaban yang sedang berjalan.");
  ctrl.abort();
  return ok(undefined);
}

export async function renameChat(chatId: string, rawTitle: string): Promise<ActionResult> {
  const me = await requireUser();
  const title = z.string().trim().min(1, "Judul tidak boleh kosong.").max(120).safeParse(rawTitle);
  if (!title.success) return fail(title.error.issues[0].message);
  if (!idSchema.safeParse(chatId).success) return fail("ID chat tidak valid.");
  const res = await db
    .update(chats)
    .set({ title: title.data })
    .where(and(eq(chats.id, chatId), chatAccess(me)))
    .returning({ id: chats.id });
  if (!res.length) return fail("Chat tidak ditemukan.");
  revalidatePath("/", "layout");
  return ok(undefined);
}

export async function reopenChat(chatId: string): Promise<ActionResult> {
  const me = await requireUser();
  if (!idSchema.safeParse(chatId).success) return fail("ID chat tidak valid.");
  const res = await db
    .update(chats)
    .set({ status: "open", resolvedAt: null })
    .where(and(eq(chats.id, chatId), isNull(chats.deletedAt), chatAccess(me)))
    .returning({ id: chats.id });
  if (!res.length) return fail("Chat tidak ditemukan.");
  revalidatePath("/", "layout");
  return ok(undefined);
}

export async function moveChatToTrash(chatId: string): Promise<ActionResult> {
  const me = await requireUser();
  if (!idSchema.safeParse(chatId).success) return fail("ID chat tidak valid.");
  const res = await db
    .update(chats)
    .set({ deletedAt: new Date() })
    .where(and(eq(chats.id, chatId), isNull(chats.deletedAt), chatAccess(me)))
    .returning({ id: chats.id });
  if (!res.length) return fail("Chat tidak ditemukan.");
  revalidatePath("/", "layout");
  return ok(undefined);
}

export async function restoreChat(chatId: string): Promise<ActionResult> {
  const me = await requireUser();
  if (!idSchema.safeParse(chatId).success) return fail("ID chat tidak valid.");
  const res = await db
    .update(chats)
    .set({ deletedAt: null })
    .where(and(eq(chats.id, chatId), isNotNull(chats.deletedAt), chatAccess(me)))
    .returning({ id: chats.id });
  if (!res.length) return fail("Chat tidak ada di Sampah.");
  revalidatePath("/", "layout");
  return ok(undefined);
}

/** Hapus permanen beserta semua pesannya. Artikel yang dibuat dari chat ini tetap ada. */
export async function deleteChatPermanently(chatId: string): Promise<ActionResult> {
  const me = await requireUser();
  if (!idSchema.safeParse(chatId).success) return fail("ID chat tidak valid.");
  const res = await db
    .delete(chats)
    .where(and(eq(chats.id, chatId), isNotNull(chats.deletedAt), chatAccess(me)))
    .returning({ id: chats.id });
  if (!res.length) return fail("Hanya chat di Sampah yang bisa dihapus permanen.");
  revalidatePath("/", "layout");
  return ok(undefined);
}
