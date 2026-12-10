import "server-only";

import { asc, desc, eq, gt, and } from "drizzle-orm";
import { connection } from "next/server";

import { requireAdmin, requireUser } from "@/server/auth/dal";
import { db, schema } from "@/server/db";

const { users, sessions } = schema;

/** Sesi aktif milik user yang sedang login. */
export async function listMySessions() {
  await connection();
  const me = await requireUser();
  const rows = await db
    .select({
      id: sessions.id,
      createdAt: sessions.createdAt,
      lastSeenAt: sessions.lastSeenAt,
      userAgent: sessions.userAgent,
      ip: sessions.ip,
    })
    .from(sessions)
    .where(and(eq(sessions.userId, me.id), gt(sessions.expiresAt, new Date())))
    .orderBy(desc(sessions.lastSeenAt));
  return rows.map((r) => ({ ...r, current: r.id === me.sessionId }));
}

/** Admin: semua user. */
export async function listUsers() {
  await connection();
  const me = await requireAdmin();
  const rows = await db
    .select({
      id: users.id,
      username: users.username,
      name: users.name,
      role: users.role,
      active: users.active,
      mustChangePassword: users.mustChangePassword,
      lastLoginAt: users.lastLoginAt,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(desc(users.active), asc(users.username));
  return rows.map((u) => ({ ...u, self: u.id === me.id }));
}
