import type { AIErrorCode } from "@/lib/ai/errors";
import type { MessageDTO } from "@/server/queries/chats";

/** Permintaan ke POST /api/chats/stream. */
export type ChatStreamRequest =
  | { action: "send"; chatId?: string; content: string; images?: { mediaType: string; data: string }[] }
  | { action: "retry"; chatId: string }
  | { action: "regenerate"; chatId: string };

/** Event NDJSON (satu objek JSON per baris) dari POST /api/chats/stream. */
export type ChatStreamEvent =
  /** Chat baru dibuat (hanya untuk pesan pertama). */
  | { type: "chat"; chatId: string; title: string }
  /** Pesan user sudah tersimpan. */
  | { type: "user"; message: MessageDTO }
  /** Pesan asisten lama dihapus untuk dibuat ulang. */
  | { type: "removed"; messageId: string }
  | { type: "start"; provider: string; model: string }
  | { type: "delta"; text: string }
  /** Jawaban selesai dan tersimpan. */
  | { type: "done"; message: MessageDTO }
  /** Dihentikan user; teks sejauh ini tersimpan (null bila belum ada teks). */
  | { type: "stopped"; message: MessageDTO | null }
  | { type: "error"; error: string; code?: AIErrorCode };
