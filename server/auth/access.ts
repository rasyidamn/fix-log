import "server-only";

import { eq, type SQL } from "drizzle-orm";

import { schema } from "@/server/db";
import { isAdmin, type SessionUser } from "./dal";

const { chats } = schema;

/**
 * Syarat SQL agar user boleh MEMBUKA / MENGUBAH chat: admin semua chat, user lain hanya miliknya.
 * Dipakai di dalam and(...): undefined = tanpa batasan.
 */
export function chatAccess(user: SessionUser): SQL | undefined {
  return isAdmin(user) ? undefined : eq(chats.authorId, user.id);
}

export type ChatScope = "mine" | "all";

/** Syarat SQL untuk DAFTAR chat: default milik sendiri; "all" hanya untuk admin. */
export function chatListScope(user: SessionUser, scope: ChatScope = "mine"): SQL | undefined {
  return scope === "all" && isAdmin(user) ? undefined : eq(chats.authorId, user.id);
}
