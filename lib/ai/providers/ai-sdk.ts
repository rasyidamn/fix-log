import "server-only";

import { createAnthropic } from "@ai-sdk/anthropic";
import { createAzure } from "@ai-sdk/azure";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { generateText, Output, streamText, type LanguageModel, type ModelMessage } from "ai";
import type { z } from "zod";

import { imagePlaceholder } from "../../attachments";
import type { AIConfig } from "../config";
import { AIError, type AIErrorContext, toAIError, userMessage } from "../errors";
import { parseJsonFromText } from "../json";
import type { AIProvider, ChatMessage } from "../types";

type ApiConfig = Exclude<AIConfig, { provider: "claude-cli" }>;

function createModel(config: ApiConfig): LanguageModel {
  switch (config.provider) {
    case "anthropic":
      return createAnthropic({ apiKey: config.apiKey })(config.model);
    case "openai":
      return createOpenAI({ apiKey: config.apiKey })(config.model);
    case "gemini":
      return createGoogleGenerativeAI({ apiKey: config.apiKey })(config.model);
    case "azure-openai":
      // Chat Completions: didukung oleh semua deployment Azure OpenAI.
      return createAzure({ apiKey: config.apiKey, resourceName: config.resourceName }).chat(config.model);
    case "openai-compatible":
      return createOpenAICompatible({
        name: "openai-compatible",
        baseURL: config.baseURL,
        // Kirim JSON schema (Ollama ≥0.5, LM Studio, vLLM mendukung). Bila ditolak, chatJSON jatuh ke parse teks.
        supportsStructuredOutputs: true,
        ...(config.apiKey ? { apiKey: config.apiKey } : {}),
      })(config.model);
  }
}

/** ChatMessage → pesan AI SDK. Tanpa `withImages`, gambar diganti teks penanda. */
function toModelMessages(messages: ChatMessage[], withImages: boolean): ModelMessage[] {
  return messages.map((m): ModelMessage => {
    const images = m.images ?? [];
    if (m.role === "assistant") return { role: "assistant", content: m.content };
    if (!images.length) return { role: "user", content: m.content };
    if (!withImages) {
      return { role: "user", content: [m.content, imagePlaceholder(images.length)].filter(Boolean).join("\n\n") };
    }
    return {
      role: "user",
      content: [
        ...images.map((img) => ({ type: "image" as const, image: img.data, mediaType: img.mediaType })),
        ...(m.content ? [{ type: "text" as const, text: m.content }] : []),
      ],
    };
  });
}

/** Provider berbasis Vercel AI SDK (Anthropic, OpenAI, Gemini, Azure, OpenAI-compatible). */
export class AISDKProvider implements AIProvider {
  readonly name: ApiConfig["provider"];
  readonly model: string;
  private readonly languageModel: LanguageModel;

  constructor(private readonly config: ApiConfig) {
    this.name = config.provider;
    this.model = config.model;
    this.languageModel = createModel(config);
  }

  private ctx(): AIErrorContext {
    return { provider: this.name, model: this.model, timeoutMs: this.config.timeoutMs };
  }

  async chat(messages: ChatMessage[], system?: string): Promise<string> {
    try {
      const { text } = await generateText({
        model: this.languageModel,
        instructions: system,
        messages: toModelMessages(messages, false),
        timeout: this.config.timeoutMs,
        maxRetries: 1,
      });
      if (!text.trim()) {
        throw new AIError("invalid_output", userMessage("invalid_output", this.ctx()), "Jawaban kosong");
      }
      return text.trim();
    } catch (err) {
      throw toAIError(err, this.ctx());
    }
  }

  async *chatStream(
    messages: ChatMessage[],
    system?: string,
    opts: { signal?: AbortSignal } = {},
  ): AsyncIterable<string> {
    let produced = false;
    try {
      const result = streamText({
        model: this.languageModel,
        instructions: system,
        messages: toModelMessages(messages, true),
        timeout: this.config.timeoutMs,
        maxRetries: 1,
        abortSignal: opts.signal,
        // Default AI SDK mencetak objek error lengkap (termasuk isi percakapan) ke console.
        // Error sudah ditangani & dicatat (tersamarkan) lewat logAIError.
        onError: () => {},
      });
      for await (const part of result.stream) {
        if (part.type === "text-delta") {
          if (part.text) {
            produced = true;
            yield part.text;
          }
        } else if (part.type === "error") {
          throw part.error;
        } else if (part.type === "abort") {
          if (opts.signal?.aborted) return;
          // Dibatalkan bukan oleh user → batas waktu (AI_TIMEOUT_MS) habis.
          throw new AIError("timeout", userMessage("timeout", this.ctx()), `Stream dihentikan setelah ${this.config.timeoutMs} ms`);
        }
      }
    } catch (err) {
      if (opts.signal?.aborted) return;
      throw toAIError(err, this.ctx());
    }
    if (!produced && !opts.signal?.aborted) {
      throw new AIError("invalid_output", userMessage("invalid_output", this.ctx()), "Jawaban kosong");
    }
  }

  /**
   * Structured output: generateText + Output.object (pengganti resmi generateObject
   * yang sudah deprecated sejak AI SDK 6). Untuk endpoint OpenAI-compatible yang tidak
   * mendukung structured output (sebagian model Ollama), jatuh ke parse JSON dari teks.
   */
  async chatJSON<T>(messages: ChatMessage[], schema: z.ZodType<T>, system?: string): Promise<T> {
    try {
      const result = await generateText({
        model: this.languageModel,
        instructions: system,
        messages: toModelMessages(messages, false),
        output: Output.object({ schema }),
        timeout: this.config.timeoutMs,
        maxRetries: 1,
      });
      return result.output as T;
    } catch (err) {
      const aiErr = toAIError(err, this.ctx());
      const canFallback =
        this.name === "openai-compatible" &&
        (aiErr.code === "invalid_output" || aiErr.code === "unknown");
      if (!canFallback) throw aiErr;
      const text = await this.chat(messages, system);
      return parseJsonFromText(text, schema, this.ctx());
    }
  }
}
