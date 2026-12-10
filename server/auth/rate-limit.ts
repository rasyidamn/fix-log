import "server-only";

/**
 * Batas percobaan login gagal, di memori proses (FixLog berjalan sebagai satu server).
 * Kunci: username + IP. Direset saat login berhasil atau setelah jendela waktu lewat.
 */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;

const globalForLimit = globalThis as unknown as { loginFailures?: Map<string, { count: number; first: number }> };
const failures = (globalForLimit.loginFailures ??= new Map());

const keyOf = (username: string, ip: string) => `${username.toLowerCase()}|${ip}`;

/** Sisa menit blokir, atau 0 bila boleh mencoba. */
export function loginBlockedMinutes(username: string, ip: string): number {
  const entry = failures.get(keyOf(username, ip));
  if (!entry) return 0;
  const elapsed = Date.now() - entry.first;
  if (elapsed > WINDOW_MS) {
    failures.delete(keyOf(username, ip));
    return 0;
  }
  return entry.count >= MAX_FAILURES ? Math.ceil((WINDOW_MS - elapsed) / 60_000) : 0;
}

export function recordLoginFailure(username: string, ip: string): void {
  const key = keyOf(username, ip);
  const entry = failures.get(key);
  if (!entry || Date.now() - entry.first > WINDOW_MS) failures.set(key, { count: 1, first: Date.now() });
  else entry.count += 1;
}

export function clearLoginFailures(username: string, ip: string): void {
  failures.delete(keyOf(username, ip));
}
