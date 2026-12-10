/**
 * Seed contoh artikel IT. Aman dijalankan berulang:
 * artikel dengan judul yang sudah ada akan dilewati (tidak ada data yang dihapus).
 *
 *   pnpm db:seed
 */
import "dotenv/config";

import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "../server/db/schema";
import { docToText, stepsToDoc } from "../lib/tiptap";

type SeedArticle = Omit<
  schema.NewArticle,
  "solution" | "solutionText" | "publishedAt"
> & { steps: string[]; intro?: string };

const seedArticles: SeedArticle[] = [
  {
    title: "Gagal menambahkan shared printer: error 0x0000011b",
    type: "wiki",
    category: "printer",
    status: "published",
    symptoms:
      'Saat menambahkan printer bersama dari print server muncul pesan:\n"Windows couldn\'t connect to the printer. Operation failed with error 0x0000011b".\nTerjadi setelah Windows Update di PC klien. Printer lokal (USB) tetap normal.',
    cause:
      "Klien dan print server berada di level update keamanan Windows yang berbeda, sehingga negosiasi autentikasi RPC untuk koneksi printer bersama ditolak.",
    steps: [
      "Install Windows Update kumulatif terbaru di print server, lalu restart server di luar jam kerja.",
      "Install update kumulatif terbaru di PC klien, lalu restart.",
      "Hapus printer lama yang gagal di Settings > Bluetooth & devices > Printers & scanners.",
      "Tambahkan ulang printer lewat \\\\printserver\\NamaPrinter.",
      "Jika harus cepat dan server belum bisa di-update: tambahkan printer langsung via IP (Add a printer using an IP address) dengan driver resmi vendor.",
    ],
    failedAttempts:
      "- Restart service Print Spooler di klien\n- Install ulang driver printer di klien\n- Restart PC klien",
    keywords: [
      "0x0000011b",
      "printer",
      "print server",
      "shared printer",
      "windows update",
    ],
  },
  {
    title: "Outlook terus meminta password (Microsoft 365)",
    type: "wiki",
    category: "email",
    status: "published",
    symptoms:
      'Outlook desktop memunculkan jendela login "Need password" berulang kali setiap beberapa menit, walaupun password sudah benar.\nOutlook Web (OWA) di browser bisa login normal.',
    cause:
      "Kredensial Office yang tersimpan di Windows Credential Manager sudah kedaluwarsa setelah user mengganti password, sehingga token lama terus ditolak.",
    steps: [
      "Tutup Outlook dan semua aplikasi Office.",
      "Buka Control Panel > Credential Manager > Windows Credentials.",
      'Hapus semua entri yang berawalan "MicrosoftOffice" (misalnya MicrosoftOffice16_Data:...).',
      "Buka Outlook dan login ulang memakai password baru.",
      "Jika masih muncul: di Outlook buka File > Office Account > Sign out, tutup semua aplikasi Office, lalu buka lagi dan sign in.",
    ],
    failedAttempts:
      "- Quick Repair Office dari Control Panel\n- Restart PC\n- Membuat ulang profil Outlook",
    keywords: [
      "outlook",
      "need password",
      "microsoft 365",
      "credential manager",
      "login berulang",
    ],
  },
  {
    title: "Akun AD terkunci berulang setelah ganti password",
    type: "wiki",
    category: "akun_ad",
    status: "published",
    symptoms:
      'Akun user terkunci beberapa kali sehari setelah mengganti password. Pesan saat login Windows:\n"The referenced account is currently locked out and may not be logged on to."',
    cause:
      "Password lama masih tersimpan di perangkat lain (email kantor di HP, WiFi kantor 802.1X, mapped drive dengan kredensial tersimpan) yang terus mencoba login dengan password lama.",
    steps: [
      'Di Domain Controller (PDC emulator), buka Event Viewer > Windows Logs > Security, filter Event ID 4740 untuk akun user, lalu catat "Caller Computer Name".',
      "Periksa perangkat yang tercatat. Jika kosong atau berupa server Exchange/RADIUS, kemungkinan sumbernya HP user.",
      "Di HP user, perbarui password akun email kantor dan WiFi kantor.",
      "Di PC user, hapus kredensial domain lama di Credential Manager, lalu map ulang drive jaringan.",
      "Unlock akun di Active Directory Users and Computers (tab Account > Unlock account).",
      "Pantau selama 1 hari dan pastikan Event ID 4740 tidak muncul lagi.",
    ],
    failedAttempts:
      "- Unlock akun berulang kali (terkunci lagi dalam 1 jam)\n- Reset password sekali lagi",
    keywords: [
      "account lockout",
      "locked out",
      "4740",
      "active directory",
      "ganti password",
    ],
  },
  {
    title: "Share drive tidak bisa dibuka: error 0x80004005",
    type: "wiki",
    category: "share_drive",
    status: "draft",
    symptoms:
      'Membuka \\\\fileserver\\data muncul pesan:\n"Windows cannot access \\\\fileserver\\data. Error code: 0x80004005 Unspecified error".\nUser lain di ruangan yang sama bisa mengakses.',
    cause:
      "Ada kredensial lama ke file server yang tersimpan (pernah login dengan akun lain), sehingga Windows memakai akun yang salah.",
    steps: [
      "Buka Command Prompt, jalankan `net use` untuk melihat koneksi yang aktif.",
      "Hapus semua koneksi: `net use * /delete /y`.",
      "Buka Credential Manager > Windows Credentials, hapus entri untuk fileserver.",
      "Sign out lalu login kembali ke Windows.",
      "Buka lagi \\\\fileserver\\data. Jika diminta, masukkan DOMAIN\\username milik user.",
    ],
    failedAttempts:
      "- ipconfig /flushdns\n- Menonaktifkan firewall Windows sementara",
    keywords: [
      "share drive",
      "0x80004005",
      "net use",
      "file server",
      "mapped drive",
    ],
  },
  {
    title: "SOP Reset Password dan Unlock Akun AD",
    type: "sop",
    category: "akun_ad",
    status: "published",
    intro:
      "Prosedur standar untuk menangani permintaan reset password atau buka kunci akun Active Directory. Tujuannya mencegah pengambilalihan akun lewat social engineering.",
    steps: [
      "Verifikasi identitas pemohon minimal dengan 2 data: NIK karyawan, nama atasan langsung, atau nomor ekstensi. Jangan proses permintaan dari alamat email eksternal.",
      "Catat permintaan sebagai tiket di helpdesk.",
      "Buka Active Directory Users and Computers, cari akun user.",
      "Klik kanan akun > Reset Password. Buat password sementara sesuai kebijakan, centang \"User must change password at next logon\", dan centang \"Unlock the user's account\" bila akun terkunci.",
      "Sampaikan password sementara langsung ke user (telepon atau tatap muka), bukan lewat email atau chat.",
      "Pastikan user berhasil login dan sudah mengganti password.",
      "Ingatkan user untuk memperbarui password di HP (email kantor, WiFi kantor).",
      "Tutup tiket dan catat tindakan yang dilakukan.",
    ],
    keywords: ["reset password", "unlock", "active directory", "sop", "akun"],
  },
];

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL belum diisi. Salin .env.example ke .env.");

  const client = postgres(url, { max: 1 });
  const db = drizzle(client, { schema });

  let inserted = 0;
  let skipped = 0;

  for (const { steps, intro, ...article } of seedArticles) {
    const existing = await db
      .select({ id: schema.articles.id })
      .from(schema.articles)
      .where(eq(schema.articles.title, article.title))
      .limit(1);

    if (existing.length) {
      skipped++;
      continue;
    }

    const solution = stepsToDoc(steps, intro);
    await db.insert(schema.articles).values({
      ...article,
      solution,
      solutionText: docToText(solution),
      publishedAt: article.status === "published" ? new Date() : null,
    });
    inserted++;
  }

  console.log(`Seed selesai: ${inserted} artikel ditambahkan, ${skipped} dilewati (sudah ada).`);
  await client.end();
}

main().catch((err) => {
  console.error("Seed gagal:", err);
  process.exit(1);
});
