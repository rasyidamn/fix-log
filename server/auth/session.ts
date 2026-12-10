import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { and, eq, gt, lt, ne } from "drizzle-orm";
import { io } from "next/cache";
import { cookies, headers } from "next/headers";

import { SESSION_COOKIE, SESSION_TTL_MS } from "@/lib/auth-constants";
import { db, schema } from "@/server/db";

const { sessions, users } = schema;

/** `last_seen_at` diperbarui paling sering sekali per jam per sesi. */
const TOUCH_INTERVAL_MS = 60 * 60 * 1000;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** IP klien (di balik proxy: X-Forwarded-For pertama). */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

/**
 * Cookie `secure` hanya untuk HTTPS: FixLog dibuka lewat http://<ip-lan>, dan browser
 * tidak mengirim cookie `secure` lewat HTTP biasa.
 */
async function isHttps(): Promise<boolean> {
  const h = await headers();
  return (h.get("x-forwarded-proto") ?? "").split(",")[0]?.trim() === "https";
}

/** Buat sesi baru dan pasang cookie-nya. Hanya bisa dipanggil dari Server Action / Route Handler. */
export async function createSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const h = await headers();
  await db.insert(sessions).values({
    id: hashToken(token),
    userId,
    expiresAt,
    userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
    ip: await clientIp(),
  });
  // Bersihkan sesi kedaluwarsa (murah, tabel kecil).
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));

  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: await isHttps(),
    path: "/",
    expires: expiresAt,
  });
}

/** Hapus sesi saat ini (logout). */
export async function deleteCurrentSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
  jar.delete(SESSION_COOKIE);
}

/** Cabut semua sesi seorang user (nonaktif, reset password, "keluar dari semua perangkat"). */
export async function deleteUserSessions(userId: string, exceptCurrent = false): Promise<void> {
  if (!exceptCurrent) {
    await db.delete(sessions).where(eq(sessions.userId, userId));
    return;
  }
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const current = token ? hashToken(token) : "";
  await db.delete(sessions).where(and(eq(sessions.userId, userId), ne(sessions.id, current)));
}

export type SessionUser = Pick<schema.User, "id" | "username" | "name" | "role" | "mustChangePassword"> & {
  sessionId: string;
};

/** User dari cookie sesi, atau null bila tidak login / sesi tidak valid / user nonaktif. */
export async function readSession(): Promise<SessionUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 200) return null;
  // Waktu sekarang dibaca di bawah: keluarkan dari prerender (Partial Prefetching bisa
  // me-resolve cookies() saat prerender runtime).
  await io();
  const id = hashToken(token);
  const [row] = await db
    .select({
      sessionId: sessions.id,
      lastSeenAt: sessions.lastSeenAt,
      id: users.id,
      username: users.username,
      name: users.name,
      role: users.role,
      mustChangePassword: users.mustChangePassword,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, id), gt(sessions.expiresAt, new Date()), eq(users.active, true)))
    .limit(1);
  if (!row) return null;

  if (Date.now() - row.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
    await db.update(sessions).set({ lastSeenAt: new Date() }).where(eq(sessions.id, id));
  }
  return {
    sessionId: row.sessionId,
    id: row.id,
    username: row.username,
    name: row.name,
    role: row.role,
    mustChangePassword: row.mustChangePassword,
  };
}
