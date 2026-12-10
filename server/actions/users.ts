"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { fail, ok, type ActionResult } from "@/lib/action-result";
import { displayNameSchema, usernameSchema } from "@/lib/validation/user";
import { requireAdmin } from "@/server/auth/dal";
import { hashPassword, passwordProblem } from "@/server/auth/password";
import { deleteUserSessions } from "@/server/auth/session";
import { db, schema } from "@/server/db";

const { users } = schema;
const idSchema = z.uuid();

const createSchema = z.object({
  username: usernameSchema,
  name: displayNameSchema,
  password: z.string().max(200),
});

function fieldErrorsOf(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) out[String(issue.path[0])] ??= issue.message;
  return out;
}

/** Admin: tambah user. Password sementara; user wajib menggantinya saat login pertama. */
export async function createUser(raw: unknown): Promise<ActionResult<{ id: string }>> {
  await requireAdmin();
  const parsed = createSchema.safeParse(raw);
  if (!parsed.success) return fail("Periksa kembali isian yang ditandai.", fieldErrorsOf(parsed.error));
  const problem = passwordProblem(parsed.data.password);
  if (problem) return fail(problem, { password: problem });

  const exists = await db.query.users.findFirst({ where: eq(users.username, parsed.data.username), columns: { id: true } });
  if (exists) return fail("Username sudah dipakai.", { username: "Username sudah dipakai." });

  const [row] = await db
    .insert(users)
    .values({
      username: parsed.data.username,
      name: parsed.data.name,
      passwordHash: await hashPassword(parsed.data.password),
      role: "admin",
      mustChangePassword: true,
    })
    .returning({ id: users.id });
  revalidatePath("/admin/users");
  return ok({ id: row.id });
}

/** Admin: reset password user lain → password sementara, wajib ganti, semua sesinya dicabut. */
export async function resetUserPassword(userId: string, password: string): Promise<ActionResult> {
  const me = await requireAdmin();
  if (!idSchema.safeParse(userId).success) return fail("ID user tidak valid.");
  if (userId === me.id) return fail("Untuk akun sendiri, gunakan halaman Akun → Ganti password.");
  const problem = passwordProblem(String(password ?? ""));
  if (problem) return fail(problem, { password: problem });

  const updated = await db
    .update(users)
    .set({ passwordHash: await hashPassword(password), mustChangePassword: true })
    .where(eq(users.id, userId))
    .returning({ id: users.id });
  if (!updated.length) return fail("User tidak ditemukan.");
  await deleteUserSessions(userId);
  revalidatePath("/admin/users");
  return ok(undefined);
}

/** Admin: aktifkan / nonaktifkan user. Menonaktifkan langsung mencabut semua sesinya. */
export async function setUserActive(userId: string, active: boolean): Promise<ActionResult> {
  const me = await requireAdmin();
  if (!idSchema.safeParse(userId).success) return fail("ID user tidak valid.");
  if (userId === me.id && !active) return fail("Anda tidak bisa menonaktifkan akun sendiri.");

  const updated = await db
    .update(users)
    .set({ active: Boolean(active) })
    .where(eq(users.id, userId))
    .returning({ id: users.id });
  if (!updated.length) return fail("User tidak ditemukan.");
  if (!active) await deleteUserSessions(userId);
  revalidatePath("/admin/users");
  return ok(undefined);
}
