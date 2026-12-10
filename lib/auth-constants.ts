/** Nama cookie sesi. Dipakai juga oleh proxy.ts (cek optimistis), jadi tanpa server-only. */
export const SESSION_COOKIE = "fixlog_session";

/** Lama sesi login (absolut, tidak diperpanjang). */
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** Halaman yang boleh dibuka tanpa login. */
export const PUBLIC_PATHS = ["/login"] as const;

/** Path internal yang aman untuk redirect setelah login (cegah open redirect). */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  if (PUBLIC_PATHS.some((p) => next === p || next.startsWith(`${p}?`))) return "/";
  return next;
}
