# FixLog

Aplikasi web internal untuk tim IT support: wiki/SOP IT, chat troubleshooting dengan AI, dan fitur **"Jadikan Dokumentasi"** yang mengubah hasil chat yang sudah selesai menjadi draf artikel wiki.

**Stack:** Next.js 16 (App Router) · TypeScript (strict) · PostgreSQL 17 + pgvector · Drizzle ORM · Tailwind CSS v4 + shadcn/ui · Tiptap · pnpm

---

## Prasyarat

| Alat | Versi | Catatan |
|---|---|---|
| Node.js | 22+ | |
| pnpm | 10+ | Di WSL, pastikan memakai pnpm **versi Linux** (lihat di bawah) |
| Docker + Docker Compose | terbaru | untuk PostgreSQL saat development |

> **Pengguna WSL:** simpan proyek di filesystem Linux (mis. `~/projects/fix-log`), bukan di `/mnt/c` atau `/mnt/e`, supaya instalasi dan hot-reload tidak lambat.
>
> Jika `which pnpm` menunjuk ke `/mnt/c/...` (pnpm Windows), pasang pnpm Linux:
> ```bash
> corepack enable --install-directory ~/.local/bin pnpm
> corepack install -g pnpm@10
> # pastikan ~/.local/bin ada di awal PATH (buka terminal baru)
> ```

## Instalasi & menjalankan

```bash
pnpm install
cp .env.example .env        # lalu sesuaikan isinya

pnpm db:up                  # jalankan PostgreSQL (Docker) di localhost:5433
pnpm db:migrate             # terapkan migrasi
pnpm db:seed                # isi contoh artikel IT (aman dijalankan berulang)
pnpm user:create            # buat akun admin pertama (interaktif)

pnpm dev                    # http://localhost:3000 → login
```

PostgreSQL dari Docker dipetakan ke port **5433** agar tidak bentrok dengan PostgreSQL lokal di 5432.

## Script

| Perintah | Fungsi |
|---|---|
| `pnpm dev` | Menjalankan server development |
| `pnpm build` / `pnpm start` | Build & jalankan mode produksi |
| `pnpm lint` / `pnpm typecheck` | ESLint / pengecekan TypeScript |
| `pnpm db:up` / `pnpm db:down` | Menyalakan / mematikan container PostgreSQL (data tetap tersimpan di volume) |
| `pnpm db:generate` | Membuat file migrasi baru dari perubahan `server/db/schema.ts` |
| `pnpm db:migrate` | Menerapkan migrasi yang belum dijalankan |
| `pnpm db:seed` | Menambahkan contoh artikel (judul yang sudah ada dilewati) |
| `pnpm db:studio` | Membuka Drizzle Studio untuk melihat isi database |
| `pnpm user:create` | Membuat akun admin dari terminal; `--username x --reset` untuk memulihkan akun yang lupa password |

## Migrasi database

Skema didefinisikan di `server/db/schema.ts`. Alur mengubah skema:

1. Edit `server/db/schema.ts`.
2. `pnpm db:generate --name=nama_perubahan` → file SQL baru di `drizzle/`.
3. Periksa SQL yang dihasilkan, lalu `pnpm db:migrate`.

Untuk SQL yang tidak bisa dibuat otomatis oleh Drizzle (trigger, extension), buat migrasi kosong dengan
`pnpm exec drizzle-kit generate --custom --name=nama` lalu tulis SQL-nya sendiri. Contoh: `drizzle/0001_extensions_and_fts.sql`.

### Ringkasan skema

- **articles**: artikel wiki/SOP. `solution` disimpan sebagai JSON Tiptap, `solution_text` adalah teks polosnya. `search_vector` (tsvector + GIN index) diisi otomatis oleh trigger dari title, keywords, symptoms, cause, dan solution_text, memakai konfigurasi `simple` (kata/kode error persis) dan `indonesian` (stemming).
- **users** / **sessions**: akun lokal dan sesi login (lihat [Login & akun](#login--akun)).
- **chats**: sesi chat (`open` / `resolved`). `author_id` = pemilik chat (null untuk chat sebelum ada login).
- **messages**: pesan chat, termasuk `ai_provider` dan `ai_model` untuk pesan dari AI.
- `deleted_at` di articles & chats untuk soft delete (Sampah). Artikel mencatat `author_id`, `updated_by`, `published_by`.
- Ekstensi `vector` (pgvector) sudah aktif; kolom embedding ditambahkan di tahap 2.

## Alur kerja

1. **Cari** di halaman utama (wiki & SOP). Kalau ketemu, ikuti solusinya.
2. Kalau tidak ketemu, klik **Tanya AI**: chat troubleshooting dengan AI (gejala → hipotesis → langkah uji → solusi).
3. Setelah kasus selesai, klik **Jadikan Dokumentasi** di halaman chat:
   - chat ditandai *Selesai*;
   - AI merangkum percakapan menjadi JSON (judul, kategori, gejala, penyebab, solusi, yang sudah dicoba, keywords), divalidasi Zod. Bila tidak valid, AI diminta mengulang sekali;
   - hasilnya disimpan sebagai **draf** dan Anda diarahkan ke halaman review.
4. **Review** draf: hanya langkah yang terbukti berhasil yang boleh ada di Solusi; langkah yang gagal ada di "Sudah dicoba". Edit bila perlu, lalu **Simpan & Terbitkan**.
5. Artikel terbit langsung bisa ditemukan lewat pencarian.

Draf AI **tidak pernah terbit otomatis**. Bila chat sudah punya draf, tombolnya berubah menjadi **Lihat draf** dan **Buat ulang draf**; buat ulang menimpa draf setelah konfirmasi.
Artikel yang sudah terbit tidak bisa ditimpa AI. Batalkan terbit dulu bila memang ingin membuat ulang.

## Chat

Pengalaman chat dibuat seperti aplikasi chat AI pada umumnya:

- Jawaban **mengalir kata per kata** (streaming) untuk semua provider. Tombol **Stop** menghentikan jawaban; teks yang sudah muncul tetap disimpan.
- **Buat ulang jawaban** (ikon ↻ di jawaban terakhir), **salin** pesan, dan tombol **Salin** di setiap blok kode.
- Chat baru dimulai dari sapaan dengan contoh masalah; URL langsung menjadi `/chat/<id>` dan chat muncul di **Chat terbaru** di sidebar.
- Tema terang/gelap (ikon matahari/bulan di pojok kiri bawah).

Cara kerja streaming: halaman chat mengirim `POST /api/chats/stream`, server menyimpan pesan user, lalu mengalirkan jawaban sebagai NDJSON (`start`, `delta`, `done`/`stopped`/`error`). Jawaban disimpan ke database setelah selesai.
Satu chat hanya bisa menerima satu jawaban AI pada satu waktu (permintaan kedua ditolak dengan status 409). Route menolak permintaan dari origin lain.
Status "sedang menjawab" disimpan di memori proses server, sehingga hanya cocok untuk satu instance server (sesuai pemakaian internal).

## Halaman

| Route | Fungsi |
|---|---|
| `/` | Cari Solusi: pencarian full-text di semua artikel terbit (wiki & SOP) |
| `/wiki`, `/sop` | Daftar artikel per tipe, dengan filter kategori, status, dan pencarian |
| `/drafts` | Draf yang menunggu review (filter tipe & kategori) |
| `/articles/new?type=wiki\|sop` | Tulis artikel baru (tersimpan sebagai draf) |
| `/articles/[id]` | Baca artikel |
| `/articles/[id]/edit` | Edit / review draf, lalu terbitkan |
| `/chat` | Daftar sesi chat troubleshooting |
| `/chat/new` | Mulai chat baru (dari pencarian yang tidak ketemu: tombol **Tanya AI**) |
| `/chat/[id]` | Percakapan dengan AI |
| `POST /api/chats/stream` | Endpoint streaming jawaban AI (dipakai halaman chat) |
| `/trash` | Sampah: pulihkan atau hapus permanen (artikel & chat) |
| `/login` | Masuk |
| `/akun`, `/akun/password` | Sesi login aktif, ganti password |
| `/admin/users` | Kelola user (admin): tambah, reset password, nonaktifkan |

**Aturan terbit:** draf boleh disimpan walau belum lengkap. Untuk terbit, solusi/langkah wajib diisi; artikel **wiki** juga wajib punya gejala dan penyebab.

**Pencarian:** mendukung kata persis (kode error seperti `0x0000011b`), sebagian kata (`print` → printer), stemming Bahasa Indonesia (`terkunci` → kunci), `"frasa persis"`, dan pengecualian `-kata`.
Stemmer bawaan PostgreSQL tidak sempurna untuk semua imbuhan (mis. `mengunci` tidak cocok dengan `kunci`), jadi isi **keywords** dengan istilah yang biasa dicari.

## Login & akun

Semua halaman dan API butuh login dengan **akun lokal FixLog** (tidak terhubung ke AD/M365).

- **Admin pertama** dibuat dari terminal: `pnpm user:create`. User berikutnya ditambahkan admin di **Kelola user**
  dengan password sementara; user wajib menggantinya saat login pertama.
- **Peran:** saat ini semua user adalah Admin. Hapus permanen artikel di Sampah hanya untuk admin.
- **Chat bersifat pribadi:** daftar chat dan sidebar hanya menampilkan chat milik sendiri. Admin bisa melihat
  semua lewat **Chat → Semua orang**. Chat lama (sebelum ada login) tidak punya pemilik dan hanya muncul di sana.
- **Artikel milik bersama:** semua user bisa membaca, mengubah, dan menerbitkan; halaman artikel menampilkan
  siapa pembuat dan pengubah terakhir.
- **Sesi:** cookie `fixlog_session` (httpOnly) berlaku 30 hari; di database hanya disimpan hash token. Reset
  password atau menonaktifkan user langsung mengeluarkan semua sesinya. Login gagal 5× (per username + IP)
  diblokir 15 menit.
- **Lupa password admin satu-satunya:** `pnpm user:create --username <nama> --reset`.
- **HTTP di LAN:** password terkirim tanpa enkripsi bila dibuka lewat `http://<ip>`. Untuk pemakaian luas,
  pasang HTTPS (reverse proxy); cookie otomatis memakai `Secure` bila request lewat HTTPS (`X-Forwarded-Proto`).

Kode: `proxy.ts` (cek cepat cookie), `server/auth/` (password scrypt, sesi, DAL `requireUser`/`requireAdmin`,
akses chat), `server/actions/auth.ts` & `users.ts`. Setiap server action, query, dan route handler memanggil
`requireUser()`/`requireAdmin()` sendiri; jangan mengandalkan `proxy.ts` saja.

## Struktur folder

```
app/                 # halaman (App Router)
components/          # komponen UI (ui/ = shadcn)
lib/                 # utilitas bersama: env, konstanta, tiptap, ai/
server/db/           # koneksi & skema Drizzle
server/queries/      # query baca (dipakai Server Components)
server/actions/      # Server Actions (mutasi)
app/api/chats/stream # route streaming jawaban AI (NDJSON)
drizzle/             # file migrasi SQL
scripts/seed.ts      # seed data
```

## Konfigurasi provider AI

Provider dipilih lewat `AI_PROVIDER` di `.env`. Semua konfigurasi dibaca **hanya di server** (Server Actions dan route handler). API key tidak pernah dikirim ke browser dan disamarkan di log.
Provider dan model yang aktif tampil di pojok kiri bawah (footer sidebar), dan setiap jawaban AI menyimpan `ai_provider` & `ai_model` di tabel `messages`.

Saat server start, konfigurasi divalidasi (Zod). Bila ada yang kurang, terminal menampilkan variabel yang belum diisi, misalnya:

```
┌─ [FixLog] Konfigurasi environment bermasalah ─────────────
│  • AI_PROVIDER=anthropic membutuhkan variabel berikut, tetapi belum diisi: ANTHROPIC_API_KEY, AI_MODEL
```

Wiki tetap bisa dipakai; halaman chat menampilkan pesan yang sama sampai konfigurasi diperbaiki.
Setelah mengubah `.env`, restart `pnpm dev`.

| `AI_PROVIDER` | Variabel wajib | Catatan |
|---|---|---|
| `claude-cli` | – (`AI_MODEL` opsional) | **Hanya untuk testing lokal.** Memakai login Claude Code di mesin server |
| `anthropic` | `ANTHROPIC_API_KEY`, `AI_MODEL` | Claude API |
| `openai` | `OPENAI_API_KEY`, `AI_MODEL` | |
| `gemini` | `GOOGLE_GENERATIVE_AI_API_KEY`, `AI_MODEL` | |
| `azure-openai` | `AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_RESOURCE_NAME`, `AZURE_OPENAI_DEPLOYMENT` | Nama deployment dipakai sebagai model; `AI_MODEL` diabaikan |
| `openai-compatible` | `OPENAI_COMPATIBLE_BASE_URL`, `AI_MODEL` | Ollama, vLLM, LM Studio, OpenRouter, dll. API key opsional |

`AI_TIMEOUT_MS` (default `120000`) berlaku untuk semua provider, sebagai batas waktu total satu jawaban.
Nama model tidak di-hardcode. Isi `AI_MODEL` sesuai daftar model di dokumentasi penyedia.

### Claude Code CLI (`claude-cli`), untuk testing lokal

```env
AI_PROVIDER=claude-cli
AI_MODEL=                  # kosong = model bawaan CLI; atau mis. claude-sonnet-5-5
```

Prasyarat: `claude` terpasang di PATH server dan sudah login (jalankan `claude` sekali lalu login).
Aplikasi menjalankan `claude -p --tools "" --no-session-persistence --max-turns 1` lewat `spawn`: `--output-format stream-json --verbose --include-partial-messages` untuk chat (streaming), `--output-format json` untuk rangkuman "Jadikan Dokumentasi". Riwayat chat dikirim lewat stdin. Pengaman tambahan:

- `--tools ""`: AI tidak bisa membaca file atau menjalankan perintah.
- `--strict-mcp-config` dan `--disable-slash-commands`: server MCP dan skill milik user tidak dimuat.
- Proses berjalan di folder kosong (`$TMPDIR/fixlog-claude-cli`), sehingga CLAUDE.md/AGENTS.md proyek tidak terbaca.
- Env berisi rahasia (API key, `DATABASE_URL`) tidak diteruskan ke proses `claude`.

Jangan dipakai untuk produksi: setiap pesan menjalankan proses CLI baru (lambat), dan memakai akun Claude pribadi di mesin itu.

### Anthropic (Claude API)

```env
AI_PROVIDER=anthropic
AI_MODEL=claude-sonnet-5-5         # atau claude-haiku-5-5 (lebih cepat/murah), claude-opus-5-5
ANTHROPIC_API_KEY=sk-ant-...
```

### OpenAI

```env
AI_PROVIDER=openai
AI_MODEL=<nama-model-openai>       # lihat daftar model di platform.openai.com
OPENAI_API_KEY=sk-...
```

### Google Gemini

```env
AI_PROVIDER=gemini
AI_MODEL=<nama-model-gemini>       # lihat daftar model di ai.google.dev
GOOGLE_GENERATIVE_AI_API_KEY=...
```

### Azure OpenAI

```env
AI_PROVIDER=azure-openai
AZURE_OPENAI_API_KEY=...
AZURE_OPENAI_RESOURCE_NAME=nama-resource    # dari https://<nama-resource>.openai.azure.com
AZURE_OPENAI_DEPLOYMENT=nama-deployment     # nama deployment di Azure AI Foundry
```

Memakai endpoint Chat Completions (`/openai/v1`) yang didukung semua deployment.

### Model lokal dengan Ollama (`openai-compatible`)

Data tidak keluar dari jaringan kantor. Contoh menjalankan Ollama dengan Docker:

```bash
docker run -d --name ollama -p 11434:11434 -v ollama:/root/.ollama ollama/ollama
# (dengan GPU NVIDIA: tambahkan --gpus=all)
docker exec -it ollama ollama pull qwen2.5:7b      # atau llama3.1:8b, dll.
```

```env
AI_PROVIDER=openai-compatible
AI_MODEL=qwen2.5:7b
OPENAI_COMPATIBLE_BASE_URL=http://localhost:11434/v1
OPENAI_COMPATIBLE_API_KEY=                  # kosongkan untuk Ollama
AI_TIMEOUT_MS=300000                        # model lokal di CPU bisa lambat
```

Endpoint lain dengan pola yang sama:

- LM Studio: `http://localhost:1234/v1`
- vLLM: `http://<host>:8000/v1`
- OpenRouter: `https://openrouter.ai/api/v1`, dengan `OPENAI_COMPATIBLE_API_KEY` diisi.

Untuk fitur "Jadikan Dokumentasi", aplikasi mengirim JSON schema (structured output). Bila server model tidak mendukungnya, aplikasi otomatis meminta JSON dalam teks biasa lalu memvalidasinya.

### Pesan error

Error dari provider diterjemahkan ke pesan Bahasa Indonesia di UI:

- API key salah
- rate limit atau kuota habis
- timeout
- model tidak ditemukan
- server tidak bisa dihubungi
- CLI belum login atau tidak terpasang

Detail teknisnya ditulis ke log server dengan prefix `[ai]`, dengan rahasia disamarkan.
Bila AI gagal menjawab, pesan user tetap tersimpan dan bisa dikirim ulang dengan tombol **Coba lagi**.
