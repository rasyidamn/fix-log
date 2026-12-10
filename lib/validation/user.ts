import { z } from "zod";

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,40}$/, "Username 3–40 karakter: huruf kecil, angka, titik, minus, atau garis bawah.");

export const displayNameSchema = z.string().trim().min(1, "Isi nama.").max(100, "Nama maksimal 100 karakter.");
