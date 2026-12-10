import "server-only";

import { and, asc, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { connection } from "next/server";
import { z } from "zod";

import { chatAccess, chatListScope, type ChatScope } from "@/server/auth/access";
import { requireUser, type SessionUser } from "@/server/auth/dal";
import { db, schema } from "@/server/db";

const { chats, messages } = schema;

export type AttachmentDTO = {
  id: string;
  mediaType: string;
  /** /api/attachments/<id>, atau blob: URL untuk pesan yang belum tersimpan. */
  url: string;
};

export type MessageDTO = {
  id: string;
  role: "user" | "assistant";
  content: string;
  attachments: AttachmentDTO[];
  aiProvider: string | null;
  aiModel: string | null;
  createdAt: string;
};

export const attachmentUrl = (id: string) => `/api/attachments/${id}`;

export function toMessageDTO(
  m: schema.Message,
  attachments: Pick<schema.MessageAttachment, "id" | "mediaType">[] = [],
): MessageDTO {
  return {
    id: m.id,
    role: m.role,
    content: m.content,
    attachments: attachments.map((a) => ({ id: a.id, mediaType: a.mediaType, url: attachmentUrl(a.id) })),
    aiProvider: m.aiProvider,
    aiModel: m.aiModel,
    createdAt: m.createdAt.toISOString(),
  };
}

// Subquery berkorelasi: nama tabel ditulis eksplisit, karena Drizzle tidak menambahkan
// nama tabel pada kolom di query satu tabel (chat_id = id akan salah merujuk ke messages).
const messageCountSql = sql<number>`(select count(*)::int from messages m where m.chat_id = "chats"."id")`;

/** Daftar chat: default milik sendiri; scope "all" (admin) menampilkan semua beserta pemiliknya. */
export async function listChats(scope: ChatScope = "mine") {
  await connection();
  const me = await requireUser();
  return db
    .select({
      id: chats.id,
      title: chats.title,
      status: chats.status,
      updatedAt: chats.updatedAt,
      ownerName: schema.users.name,
      messageCount: messageCountSql,
      lastMessage: sql<string | null>`(select left(m.content, 160) from messages m where m.chat_id = "chats"."id" order by m.created_at desc limit 1)`,
    })
    .from(chats)
    .leftJoin(schema.users, eq(schema.users.id, chats.authorId))
    .where(and(isNull(chats.deletedAt), chatListScope(me, scope)))
    .orderBy(desc(chats.updatedAt));
}

export async function getChatWithMessages(id: string) {
  await connection();
  const me = await requireUser();
  if (!z.uuid().safeParse(id).success) return null;
  const chat = await db.query.chats.findFirst({
    where: and(eq(chats.id, id), isNull(chats.deletedAt), chatAccess(me)),
    with: {
      author: { columns: { id: true, name: true } },
      messages: {
        orderBy: [asc(messages.createdAt)],
        with: {
          attachments: {
            // Tanpa kolom data: gambar dimuat terpisah lewat /api/attachments/<id>.
            columns: { id: true, mediaType: true },
            orderBy: [asc(schema.messageAttachments.createdAt)],
          },
        },
      },
    },
  });
  return chat ?? null;
}

export async function listTrashedChats(scope: ChatScope = "mine") {
  await connection();
  const me = await requireUser();
  return db
    .select({
      id: chats.id,
      title: chats.title,
      status: chats.status,
      deletedAt: chats.deletedAt,
      messageCount: messageCountSql,
    })
    .from(chats)
    .where(and(isNotNull(chats.deletedAt), chatListScope(me, scope)))
    .orderBy(desc(chats.deletedAt));
}

/** Artikel (draf/terbit) yang dibuat dari chat ini, bila ada dan tidak di Sampah. */
export async function getChatArticle(chatId: string) {
  await connection();
  await requireUser();
  const row = await db.query.articles.findFirst({
    where: and(eq(schema.articles.sourceChatId, chatId), isNull(schema.articles.deletedAt)),
    columns: { id: true, status: true, title: true },
    orderBy: [desc(schema.articles.createdAt)],
  });
  return row ?? null;
}

/** Chat terbaru untuk sidebar. */
export async function listRecentChats(limit = 15) {
  await connection();
  const me = await requireUser();
  return db
    .select({ id: chats.id, title: chats.title, status: chats.status })
    .from(chats)
    .where(and(isNull(chats.deletedAt), chatListScope(me)))
    .orderBy(desc(chats.updatedAt))
    .limit(limit);
}

/** Satu lampiran beserta datanya, bila user boleh membuka chat pemiliknya (null bila tidak). */
export async function getAttachment(id: string, user: SessionUser) {
  if (!z.uuid().safeParse(id).success) return null;
  const { messageAttachments } = schema;
  const [row] = await db
    .select({ mediaType: messageAttachments.mediaType, data: messageAttachments.data })
    .from(messageAttachments)
    .innerJoin(messages, eq(messages.id, messageAttachments.messageId))
    .innerJoin(chats, eq(chats.id, messages.chatId))
    .where(and(eq(messageAttachments.id, id), chatAccess(user)))
    .limit(1);
  return row ?? null;
}
