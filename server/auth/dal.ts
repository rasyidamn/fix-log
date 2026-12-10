import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { readSession, type SessionUser } from "./session";

/**
 * Data Access Layer autentikasi. SEMUA server action, route handler, dan query memanggil
 * salah satu fungsi ini; proxy.ts hanya pemeriksaan cepat (cookie ada / tidak).
 */

/** User yang sedang login (dihitung sekali per request), atau null. */
export const getCurrentUser = cache(readSession);

export type { SessionUser };

/**
 * Wajib login. Tanpa sesi → ke /login. User yang wajib ganti password diarahkan ke
 * /akun/password, kecuali `allowPasswordChange` (dipakai oleh aksi ganti password & logout).
 */
export async function requireUser(opts: { allowPasswordChange?: boolean } = {}): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword && !opts.allowPasswordChange) redirect("/akun/password");
  return user;
}

/** Wajib admin. */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/");
  return user;
}

export const isAdmin = (user: Pick<SessionUser, "role">) => user.role === "admin";

/** Untuk Route Handler API: user atau null (pemanggil mengembalikan 401, bukan redirect). */
export async function getApiUser(): Promise<SessionUser | null> {
  const user = await getCurrentUser();
  return user && !user.mustChangePassword ? user : null;
}
