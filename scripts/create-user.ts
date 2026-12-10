/**
 * Buat akun FixLog dari terminal (untuk admin pertama, atau memulihkan akses bila lupa password).
 *
 *   pnpm user:create                         # interaktif
 *   pnpm user:create --username ilham --name "Ilham R"
 *   pnpm user:create --username ilham --reset   # set ulang password akun yang sudah ada
 *
 * Password diketik tersembunyi (atau lewat env FIXLOG_PASSWORD untuk otomatisasi).
 * Password yang dipilih sendiri di sini tidak wajib diganti saat login.
 */
import "dotenv/config";

import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";

import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { displayNameSchema, usernameSchema } from "../lib/validation/user";
import { hashPassword, passwordProblem } from "../server/auth/password";
import * as schema from "../server/db/schema";

const { values: args } = parseArgs({
  options: { username: { type: "string" }, name: { type: "string" }, reset: { type: "boolean", default: false } },
});

async function ask(question: string): Promise<string> {
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    return (await rl.question(question)).trim();
  } finally {
    rl.close();
  }
}

/** Input tersembunyi (karakter tidak ditampilkan). */
async function askHidden(question: string): Promise<string> {
  const rl = createInterface({ input: stdin, output: stdout, terminal: true });
  const out = rl as unknown as { _writeToOutput: (s: string) => void };
  let muted = false;
  out._writeToOutput = (s: string) => {
    if (!muted) stdout.write(s);
  };
  try {
    const answer = rl.question(question);
    muted = true;
    const result = await answer;
    stdout.write("\n");
    return result;
  } finally {
    rl.close();
  }
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL belum diatur (lihat .env).");
  const client = postgres(url, { max: 1 });
  const db = drizzle(client, { schema });

  try {
    const username = usernameSchema.parse(args.username ?? (await ask("Username: ")));
    const existing = await db.query.users.findFirst({ where: eq(schema.users.username, username) });
    if (existing && !args.reset) throw new Error(`Username "${username}" sudah ada. Pakai --reset untuk mengganti passwordnya.`);
    if (!existing && args.reset) throw new Error(`Username "${username}" tidak ditemukan.`);

    const name = existing ? existing.name : displayNameSchema.parse(args.name ?? (await ask("Nama lengkap: ")));

    let password = process.env.FIXLOG_PASSWORD ?? "";
    if (!password) {
      password = await askHidden("Password (min. 10 karakter): ");
      const again = await askHidden("Ulangi password: ");
      if (password !== again) throw new Error("Password tidak sama.");
    }
    const problem = passwordProblem(password);
    if (problem) throw new Error(problem);
    const passwordHash = await hashPassword(password);

    if (existing) {
      await db
        .update(schema.users)
        .set({ passwordHash, mustChangePassword: false, active: true })
        .where(eq(schema.users.id, existing.id));
      // Cabut semua sesi lama.
      await db.delete(schema.sessions).where(eq(schema.sessions.userId, existing.id));
      console.log(`✓ Password "${username}" diganti, akun diaktifkan, semua sesi lama dikeluarkan.`);
    } else {
      await db.insert(schema.users).values({ username, name, passwordHash, role: "admin", mustChangePassword: false });
      console.log(`✓ Admin "${username}" (${name}) dibuat. Silakan login di /login.`);
    }
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  const msg = err?.issues?.[0]?.message ?? err?.message ?? String(err);
  console.error(`✗ ${msg}`);
  process.exit(1);
});
