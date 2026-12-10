import "server-only";

import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import type { ChatMessage } from "@/lib/ai";
import {
  detectImageType,
  isImageMediaType,
  MAX_HISTORY_IMAGES,
  MAX_IMAGE_BYTES,
  MAX_IMAGES_PER_MESSAGE,
  type ImageMediaType,
} from "@/lib/attachments";
import { chatAccess } from "@/server/auth/access";
import type { SessionUser } from "@/server/auth/dal";
import { db, schema } from "@/server/db";

const { chats, messages } = schema;

export const chatIdSchema = z.uuid();

export const contentSchema = z
  .string()
  .trim()
  .max(20_000, "Pesan terlalu panjang (maks. 20.000 karakter).");

export type UploadedImage = { mediaType: ImageMediaType; data: Buffer };

/** Gambar dari klien (base64). Jenis file dicek dari isinya, bukan dari klaim klien. */
export const imagesSchema = z
  .array(z.object({ mediaType: z.string(), data: z.base64() }))
  .max(MAX_IMAGES_PER_MESSAGE, `Maksimal ${MAX_IMAGES_PER_MESSAGE} gambar per pesan.`)
  .transform((items, ctx): UploadedImage[] => {
    const out: UploadedImage[] = [];
    for (const item of items) {
      const data = Buffer.from(item.data, "base64");
      const detected = detectImageType(data);
      if (!detected || !isImageMediaType(item.mediaType)) {
        ctx.addIssue({ code: "custom", message: "Hanya gambar PNG, JPEG, WebP, atau GIF yang didukung." });
        return z.NEVER;
      }
      if (data.length > MAX_IMAGE_BYTES) {
        ctx.addIssue({ code: "custom", message: `Gambar terlalu besar (maks. ${MAX_IMAGE_BYTES / 1024 / 1024} MB).` });
        return z.NEVER;
      }
      out.push({ mediaType: detected, data });
    }
    return out;
  });

export function makeTitle(content: string, imageCount = 0): string {
  const oneLine = content.replace(/\s+/g, " ").trim() || (imageCount ? "Gambar" : "Chat baru");
  return oneLine.length > 80 ? `${oneLine.slice(0, 77)}…` : oneLine;
}

/** Riwayat chat untuk dikirim ke AI, termasuk gambar (hanya yang terbaru, lihat MAX_HISTORY_IMAGES). */
export async function loadHistory(chatId: string): Promise<ChatMessage[]> {
  const rows = await db.query.messages.findMany({
    where: eq(messages.chatId, chatId),
    orderBy: [asc(messages.createdAt)],
    with: {
      attachments: {
        columns: { mediaType: true, data: true },
        orderBy: [asc(schema.messageAttachments.createdAt)],
      },
    },
  });
  let budget = MAX_HISTORY_IMAGES;
  const history: ChatMessage[] = [];
  // Dari pesan terbaru ke terlama: gambar lama di luar batas diganti teks penanda.
  for (const m of rows.toReversed()) {
    const images = m.attachments.filter((a) => isImageMediaType(a.mediaType));
    const kept = images.slice(0, Math.max(0, budget));
    budget -= kept.length;
    const dropped = images.length - kept.length;
    history.push({
      role: m.role,
      content: dropped ? [m.content, `[${dropped} gambar lama tidak disertakan]`].filter(Boolean).join("\n\n") : m.content,
      images: kept.map((a) => ({ mediaType: a.mediaType as ImageMediaType, data: a.data })),
    });
  }
  return history.reverse();
}

/** Chat yang masih terbuka (bukan selesai/di Sampah), atau pesan error dalam Bahasa Indonesia. */
export async function getOpenChat(chatId: string, user: SessionUser) {
  if (!chatIdSchema.safeParse(chatId).success) return { error: "ID chat tidak valid." } as const;
  const chat = await db.query.chats.findFirst({
    where: and(eq(chats.id, chatId), isNull(chats.deletedAt), chatAccess(user)),
    columns: { id: true, status: true },
  });
  if (!chat) return { error: "Chat tidak ditemukan atau sudah dipindahkan ke Sampah." } as const;
  if (chat.status === "resolved") {
    return { error: "Chat ini sudah ditandai selesai. Buka kembali untuk melanjutkan." } as const;
  }
  return { chat } as const;
}
