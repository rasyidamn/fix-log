import { relations, sql } from "drizzle-orm";
import {
  check,
  customType,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { ARTICLE_CATEGORIES } from "../../lib/constants";
import type { TiptapDoc } from "../../lib/tiptap";

/** Kolom tsvector untuk full-text search. Diisi oleh trigger di database. */
const tsvector = customType<{ data: string }>({
  dataType() {
    return "tsvector";
  },
});

/** Data biner (bytea), dibaca/ditulis sebagai Buffer oleh driver postgres-js. */
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

export const articleTypeEnum = pgEnum("article_type", ["wiki", "sop"]);
export const articleStatusEnum = pgEnum("article_status", [
  "draft",
  "published",
]);
export const articleCategoryEnum = pgEnum(
  "article_category",
  ARTICLE_CATEGORIES,
);
export const chatStatusEnum = pgEnum("chat_status", ["open", "resolved"]);
export const messageRoleEnum = pgEnum("message_role", ["user", "assistant"]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const chats = pgTable(
  "chats",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull().default("Chat baru"),
    status: chatStatusEnum("status").notNull().default("open"),
    /** Disiapkan untuk autentikasi nanti; belum ada tabel users. */
    authorId: uuid("author_id"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    /** Soft delete: terisi = ada di Sampah. */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("chats_updated_at_idx").on(t.updatedAt),
    index("chats_deleted_at_idx").on(t.deletedAt),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    chatId: uuid("chat_id")
      .notNull()
      .references(() => chats.id, { onDelete: "cascade" }),
    role: messageRoleEnum("role").notNull(),
    content: text("content").notNull(),
    /** Provider & model yang menghasilkan pesan (hanya untuk role assistant). */
    aiProvider: text("ai_provider"),
    aiModel: text("ai_model"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("messages_chat_id_created_at_idx").on(t.chatId, t.createdAt)],
);

/** Gambar yang ditempel user di pesan chat. Disimpan di database agar ikut ter-backup. */
export const messageAttachments = pgTable(
  "message_attachments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    messageId: uuid("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    /** image/png, image/jpeg, image/webp, atau image/gif (sudah diverifikasi dari isi file). */
    mediaType: text("media_type").notNull(),
    size: integer("size").notNull(),
    data: bytea("data").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("message_attachments_message_id_idx").on(t.messageId)],
);

export const articles = pgTable(
  "articles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    type: articleTypeEnum("type").notNull(),
    category: articleCategoryEnum("category").notNull(),
    /** Teks polos turunan dari `symptomsDoc`, untuk pencarian & cuplikan. */
    symptoms: text("symptoms"),
    /** Teks polos turunan dari `causeDoc`, untuk pencarian & cuplikan. */
    cause: text("cause"),
    /** Gejala & penyebab (dokumen Tiptap). Null pada artikel lama: pakai textToDoc(symptoms/cause). */
    symptomsDoc: jsonb("symptoms_doc").$type<TiptapDoc>(),
    causeDoc: jsonb("cause_doc").$type<TiptapDoc>(),
    /** Dokumen Tiptap (JSON). */
    solution: jsonb("solution").$type<TiptapDoc>().notNull(),
    /** Teks polos turunan dari `solution`, untuk pencarian & cuplikan. */
    solutionText: text("solution_text").notNull().default(""),
    failedAttempts: text("failed_attempts"),
    keywords: text("keywords")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    status: articleStatusEnum("status").notNull().default("draft"),
    sourceChatId: uuid("source_chat_id").references(() => chats.id, {
      onDelete: "set null",
    }),
    /** Disiapkan untuk autentikasi nanti; belum ada tabel users. */
    authorId: uuid("author_id"),
    /** Provider & model yang membuat draf (bila dibuat dari chat). */
    aiProvider: text("ai_provider"),
    aiModel: text("ai_model"),
    /** Diisi trigger `articles_search_vector_trigger`. Jangan ditulis dari aplikasi. */
    searchVector: tsvector("search_vector"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    /** Soft delete: terisi = ada di Sampah. */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("articles_search_vector_idx").using("gin", t.searchVector),
    index("articles_type_status_idx").on(t.type, t.status),
    index("articles_category_idx").on(t.category),
    index("articles_source_chat_id_idx").on(t.sourceChatId),
    index("articles_deleted_at_idx").on(t.deletedAt),
  ],
);

/**
 * "Artikel terkait": dua artikel yang saling ditautkan, mis. gejala sama dengan penyebab berbeda.
 * Satu baris per pasangan (article_a < article_b); berlaku dua arah.
 */
export const articleLinks = pgTable(
  "article_links",
  {
    articleA: uuid("article_a")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    articleB: uuid("article_b")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.articleA, t.articleB] }),
    index("article_links_article_b_idx").on(t.articleB),
    check("article_links_ordered", sql`${t.articleA} < ${t.articleB}`),
  ],
);

export const chatsRelations = relations(chats, ({ many }) => ({
  messages: many(messages),
  articles: many(articles),
}));

export const messagesRelations = relations(messages, ({ one, many }) => ({
  chat: one(chats, { fields: [messages.chatId], references: [chats.id] }),
  attachments: many(messageAttachments),
}));

export const messageAttachmentsRelations = relations(messageAttachments, ({ one }) => ({
  message: one(messages, { fields: [messageAttachments.messageId], references: [messages.id] }),
}));

export const articlesRelations = relations(articles, ({ one }) => ({
  sourceChat: one(chats, {
    fields: [articles.sourceChatId],
    references: [chats.id],
  }),
}));

export type Article = typeof articles.$inferSelect;
export type NewArticle = typeof articles.$inferInsert;
export type Chat = typeof chats.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type MessageAttachment = typeof messageAttachments.$inferSelect;
