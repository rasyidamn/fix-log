import type { z } from "zod";

import type { ImageMediaType } from "../attachments";
import type { ProviderName } from "./config";

export type { ProviderName };

export type ChatImage = {
  mediaType: ImageMediaType;
  data: Uint8Array;
};

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  /** Gambar yang dilampirkan user (hanya role user). */
  images?: ChatImage[];
};

/**
 * Kontrak yang dipakai kode fitur. Kode fitur tidak boleh tahu provider mana yang aktif.
 * - chat():     jawaban teks biasa.
 * - chatStream(): jawaban teks yang dikirim bertahap (potongan teks), untuk UI chat.
 * - chatJSON(): jawaban terstruktur yang sudah divalidasi skema Zod.
 * Gambar (ChatMessage.images) dikirim ke model oleh chatStream; chat()/chatJSON() hanya teks.
 */
export interface AIProvider {
  readonly name: ProviderName;
  /** Nama model yang dipakai (untuk ditampilkan & disimpan di kolom ai_model). */
  readonly model: string;
  chat(messages: ChatMessage[], system?: string): Promise<string>;
  /**
   * Menghasilkan potongan teks (delta) secara berurutan. Melempar AIError bila gagal.
   * Bila `signal` dibatalkan, stream berhenti tanpa error (teks sejauh ini sudah diterima pemanggil).
   */
  chatStream(messages: ChatMessage[], system?: string, opts?: { signal?: AbortSignal }): AsyncIterable<string>;
  chatJSON<T>(messages: ChatMessage[], schema: z.ZodType<T>, system?: string): Promise<T>;
}
