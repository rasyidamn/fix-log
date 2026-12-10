"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";

import { fail, ok, type ActionResult } from "@/lib/action-result";
import { safeNextPath } from "@/lib/auth-constants";
import { requireUser } from "@/server/auth/dal";
import { dummyPasswordHash, hashPassword, passwordProblem, verifyPassword } from "@/server/auth/password";
import { clearLoginFailures, loginBlockedMinutes, recordLoginFailure } from "@/server/auth/rate-limit";
import { clientIp, createSession, deleteCurrentSession, deleteUserSessions } from "@/server/auth/session";
import { db, schema } from "@/server/db";

const { users, sessions } = schema;

const loginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1, "Isi username.").max(100),
  password: z.string().min(1, "Isi password.").max(200),
  next: z.string().max(500).optional(),
});

const WRONG = "Username atau password salah.";

/** Login dengan akun lokal. Berhasil → cookie sesi dipasang lalu redirect. */
export async function login(raw: unknown): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? WRONG);
  const { username, password, next } = parsed.data;

  const ip = await clientIp();
  const blocked = loginBlockedMinutes(username, ip);
  if (blocked) return fail(`Terlalu banyak percobaan gagal. Coba lagi dalam ${blocked} menit.`);

  const user = await db.query.users.findFirst({ where: eq(users.username, username) });
  // Tetap jalankan scrypt walau user tidak ada, agar waktu respons tidak membocorkan username.
  const valid = await verifyPassword(password, user?.passwordHash ?? (await dummyPasswordHash()));
  if (!user || !valid || !user.active) {
    recordLoginFailure(username, ip);
    return fail(user && valid && !user.active ? "Akun ini dinonaktifkan. Hubungi admin." : WRONG);
  }

  clearLoginFailures(username, ip);
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
  await createSession(user.id);
  redirect(user.mustChangePassword ? "/akun/password" : safeNextPath(next));
}

export async function logout(): Promise<void> {
  await deleteCurrentSession();
  redirect("/login");
}

const changeSchema = z
  .object({
    current: z.string().min(1, "Isi password saat ini.").max(200),
    next: z.string().max(200),
    confirm: z.string().max(200),
  })
  .superRefine((v, ctx) => {
    const problem = passwordProblem(v.next);
    if (problem) ctx.addIssue({ code: "custom", path: ["next"], message: problem });
    if (v.next !== v.confirm) ctx.addIssue({ code: "custom", path: ["confirm"], message: "Konfirmasi password tidak sama." });
    if (v.next === v.current) ctx.addIssue({ code: "custom", path: ["next"], message: "Password baru harus berbeda." });
  });

/** Ganti password sendiri. Sesi lain milik user ini dicabut; sesi saat ini tetap. */
export async function changePassword(raw: unknown): Promise<ActionResult> {
  const me = await requireUser({ allowPasswordChange: true });
  const parsed = changeSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return fail("Periksa kembali isian yang ditandai.", fieldErrors);
  }
  const user = await db.query.users.findFirst({ where: eq(users.id, me.id), columns: { passwordHash: true } });
  if (!user || !(await verifyPassword(parsed.data.current, user.passwordHash))) {
    return fail("Password saat ini salah.", { current: "Password saat ini salah." });
  }
  await db
    .update(users)
    .set({ passwordHash: await hashPassword(parsed.data.next), mustChangePassword: false })
    .where(eq(users.id, me.id));
  await deleteUserSessions(me.id, true);
  return ok(undefined);
}

/** Keluar dari semua perangkat lain (sesi saat ini tetap). */
export async function logoutOtherSessions(): Promise<ActionResult> {
  const me = await requireUser();
  await deleteUserSessions(me.id, true);
  return ok(undefined);
}

/** Cabut satu sesi milik sendiri. */
export async function revokeSession(sessionId: string): Promise<ActionResult> {
  const me = await requireUser();
  if (typeof sessionId !== "string" || sessionId.length !== 64) return fail("Sesi tidak valid.");
  if (sessionId === me.sessionId) return fail("Gunakan tombol Keluar untuk sesi ini.");
  await db.delete(sessions).where(and(eq(sessions.id, sessionId), eq(sessions.userId, me.id)));
  return ok(undefined);
}
