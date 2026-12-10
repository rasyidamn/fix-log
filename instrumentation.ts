/**
 * Dijalankan sekali saat server Next.js start: validasi konfigurasi env dan
 * tampilkan pesan yang jelas. Server tetap berjalan (wiki tetap bisa dipakai),
 * fitur AI akan menampilkan error yang sama di UI.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { readAIConfig, PROVIDER_LABELS } = await import("./lib/ai/config");
  const problems: string[] = [];

  if (!process.env.DATABASE_URL?.trim()) {
    problems.push("DATABASE_URL belum diisi");
  }

  const ai = readAIConfig();
  if (!ai.ok) {
    problems.push(...ai.errors);
  } else {
    const { config } = ai;
    const model = config.model ?? "model bawaan CLI";
    console.log(`[FixLog] AI aktif: ${PROVIDER_LABELS[config.provider]} (${config.provider}) · ${model}`);
    if (config.provider === "claude-cli" && process.env.NODE_ENV === "production") {
      console.warn("[FixLog] Peringatan: claude-cli hanya untuk testing lokal, bukan untuk produksi.");
    }
  }

  if (problems.length) {
    console.error(
      [
        "",
        "┌─ [FixLog] Konfigurasi environment bermasalah ─────────────",
        ...problems.map((p) => `│  • ${p}`),
        "│  Periksa file .env (contoh lengkap ada di .env.example).",
        "└────────────────────────────────────────────────────────────",
        "",
      ].join("\n"),
    );
  }
}
