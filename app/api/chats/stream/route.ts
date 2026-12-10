import { desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { AIError, getAI, logAIError, type AIProvider } from "@/lib/ai";
import { CHAT_SYSTEM_PROMPT, wikiContextBlock } from "@/lib/ai/prompts";
import { MAX_IMAGE_BYTES, MAX_IMAGES_PER_MESSAGE } from "@/lib/attachments";
import type { ChatStreamEvent } from "@/lib/chat-stream";
import { chatIdSchema, contentSchema, getOpenChat, imagesSchema, loadHistory, makeTitle } from "@/server/chat-service";
import { activeStreams } from "@/server/active-streams";
import { getApiUser } from "@/server/auth/dal";
import { db, schema } from "@/server/db";
import { findSimilarArticles } from "@/server/queries/articles";
import { toMessageDTO } from "@/server/queries/chats";

const { chats, messages, messageAttachments } = schema;

const requestSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("send"),
      chatId: chatIdSchema.optional(),
      content: contentSchema,
      images: imagesSchema.default([]),
    })
    .refine((r) => r.content.length > 0 || r.images.length > 0, {
      path: ["content"],
      message: "Pesan tidak boleh kosong.",
    }),
  z.object({ action: z.literal("retry"), chatId: chatIdSchema }),
  z.object({ action: z.literal("regenerate"), chatId: chatIdSchema }),
]);


const MAX_BODY_BYTES = Math.ceil((MAX_IMAGES_PER_MESSAGE * MAX_IMAGE_BYTES * 4) / 3) + 1024 * 1024;

const json = (status: number, error: string) => Response.json({ error }, { status });

/** Tolak permintaan lintas situs (route handler tidak punya proteksi CSRF bawaan seperti Server Action). */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * POST /api/chats/stream: kirim pesan / coba lagi / buat ulang jawaban, lalu alirkan
 * jawaban AI sebagai NDJSON (lihat ChatStreamEvent). Jawaban disimpan setelah selesai;
 * bila dihentikan user, teks sejauh ini tetap disimpan.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return json(403, "Permintaan ditolak.");
  const user = await getApiUser();
  if (!user) return json(401, "Sesi login berakhir. Muat ulang halaman lalu login kembali.");
  // Gambar dikirim sebagai base64 (±4/3 ukuran asli); tolak body yang jelas kebesaran.
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
    return json(413, "Lampiran terlalu besar.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(400, "Permintaan tidak valid.");
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const own = issue.path[0] === "content" || issue.path[0] === "images";
    return json(400, own ? issue.message : "Permintaan tidak valid.");
  }
  const req = parsed.data;

  // Validasi sebelum stream dimulai, agar error bisa dikembalikan sebagai status HTTP.
  const pre: ChatStreamEvent[] = [];
  let chatId: string;
  if (req.action === "send" && !req.chatId) {
    const title = makeTitle(req.content, req.images.length);
    const [chat] = await db.insert(chats).values({ title, authorId: user.id }).returning({ id: chats.id });
    chatId = chat.id;
    pre.push({ type: "chat", chatId, title });
  } else {
    chatId = req.chatId!;
    const found = await getOpenChat(chatId, user);
    if ("error" in found) return json(409, found.error ?? "Chat tidak valid.");
  }

  if (activeStreams.has(chatId)) {
    return json(409, "AI masih menyusun jawaban untuk chat ini (mungkin di tab lain). Tunggu sebentar.");
  }
  const abort = new AbortController();
  activeStreams.set(chatId, abort);
  const bail = (status: number, error: string) => {
    activeStreams.delete(chatId);
    return json(status, error);
  };

  try {
    if (req.action === "send") {
      const images = req.images;
      const { msg, saved } = await db.transaction(async (tx) => {
        const [msg] = await tx.insert(messages).values({ chatId, role: "user", content: req.content }).returning();
        const saved = images.length
          ? await tx
              .insert(messageAttachments)
              .values(images.map((img) => ({ messageId: msg.id, mediaType: img.mediaType, size: img.data.length, data: img.data })))
              .returning({ id: messageAttachments.id, mediaType: messageAttachments.mediaType })
          : [];
        await tx.update(chats).set({ updatedAt: new Date() }).where(eq(chats.id, chatId));
        return { msg, saved };
      });
      pre.push({ type: "user", message: toMessageDTO(msg, saved) });
    } else {
      const last = await db.query.messages.findFirst({
        where: eq(messages.chatId, chatId),
        orderBy: [desc(messages.createdAt)],
      });
      if (!last) return bail(409, "Chat ini belum berisi pesan.");
      if (req.action === "regenerate") {
        if (last.role !== "assistant") return bail(409, "Tidak ada jawaban AI untuk dibuat ulang.");
        await db.delete(messages).where(eq(messages.id, last.id));
        pre.push({ type: "removed", messageId: last.id });
      } else if (last.role !== "user") {
        return bail(409, "Pesan terakhir sudah dijawab AI.");
      }
    }
  } catch (err) {
    activeStreams.delete(chatId);
    throw err;
  }

  request.signal.addEventListener("abort", () => abort.abort(), { once: true });
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const send = (ev: ChatStreamEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(ev)}\n`));
        } catch {
          open = false;
        }
      };

      let ai: AIProvider | null = null;
      let text = "";
      try {
        pre.forEach(send);
        const history = await loadHistory(chatId);
        // Artikel wiki terbit yang mirip dengan cerita user; gagal mencari tidak menggagalkan chat.
        const userText = history
          .filter((m) => m.role === "user")
          .map((m) => m.content)
          .join("\n")
          .slice(-2000);
        const wiki = await findSimilarArticles({ text: userText, publishedOnly: true, limit: 3 }).catch((err) => {
          console.error("[FixLog] Gagal mencari artikel wiki untuk konteks chat:", err);
          return [];
        });
        ai = getAI();
        send({ type: "start", provider: ai.name, model: ai.model });
        for await (const delta of ai.chatStream(
          history,
          CHAT_SYSTEM_PROMPT + wikiContextBlock(wiki),
          { signal: abort.signal },
        )) {
          text += delta;
          send({ type: "delta", text: delta });
        }

        const content = text.trim();
        if (abort.signal.aborted) {
          const saved = content
            ? (await db.insert(messages).values({ chatId, role: "assistant", content, aiProvider: ai.name, aiModel: ai.model }).returning())[0]
            : null;
          send({ type: "stopped", message: saved ? toMessageDTO(saved) : null });
        } else {
          if (!content) throw new AIError("invalid_output", "AI mengembalikan jawaban kosong. Coba lagi.", "Jawaban kosong");
          const [saved] = await db
            .insert(messages)
            .values({ chatId, role: "assistant", content, aiProvider: ai.name, aiModel: ai.model })
            .returning();
          send({ type: "done", message: toMessageDTO(saved) });
        }
        await db.update(chats).set({ updatedAt: new Date() }).where(eq(chats.id, chatId));
      } catch (err) {
        const aiErr =
          err instanceof AIError
            ? err
            : new AIError("unknown", "Terjadi kesalahan tak terduga saat menghubungi AI.", String(err));
        logAIError(aiErr, { provider: ai?.name ?? "-", model: ai?.model }, "chat");
        send({ type: "error", error: aiErr.message, code: aiErr.code });
      } finally {
        activeStreams.delete(chatId);
        revalidatePath("/", "layout");
        open = false;
        try {
          controller.close();
        } catch {
          /* sudah ditutup */
        }
      }
    },
    cancel() {
      // Klien memutus koneksi (tombol Stop / tab ditutup).
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
