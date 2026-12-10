import { ArrowRight, MessageSquare, Search, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ArticleList } from "@/components/articles/article-list";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Button } from "@/components/ui/button";
import { CATEGORY_LABELS, type ArticleCategory } from "@/lib/constants";
import { articleFiltersSchema } from "@/lib/validation/article";
import { searchArticles } from "@/server/queries/articles";

export const metadata: Metadata = { title: "Cari Solusi" };

const QUICK_CATEGORIES: ArticleCategory[] = ["printer", "jaringan", "email", "akun_ad", "share_drive"];

export default function HomePage({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <HomeContent searchParams={searchParams} />
    </Suspense>
  );
}

async function HomeContent({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const raw = await searchParams;
  const { q } = articleFiltersSchema.parse({ q: Array.isArray(raw.q) ? raw.q[0] : raw.q });

  // Pencarian utama hanya menampilkan artikel terbit (wiki & SOP).
  const items = await searchArticles({ q, status: "published", limit: q ? 30 : 8 });

  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <section className="space-y-6 pt-4 text-center sm:pt-12">
        <div className="space-y-3">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Ada masalah apa hari ini?</h1>
          <p className="text-muted-foreground">
            Cari dulu di wiki & SOP. Tempel pesan error persis untuk hasil terbaik.
          </p>
        </div>

        {/* Form GET biasa: tetap berfungsi tanpa JavaScript */}
        <form
          action="/"
          role="search"
          className="flex items-center gap-1 rounded-2xl border bg-background p-1.5 shadow-sm transition-shadow focus-within:border-ring/60 focus-within:shadow-md dark:bg-muted/30"
        >
          <Search className="ml-3 size-5 shrink-0 text-muted-foreground" />
          <input
            key={q ?? ""}
            name="q"
            type="search"
            defaultValue={q}
            autoFocus
            placeholder="Contoh: printer 0x0000011b, outlook minta password…"
            className="h-11 min-w-0 flex-1 bg-transparent px-2 text-base outline-none placeholder:text-muted-foreground"
            aria-label="Cari solusi"
          />
          <Button type="submit" size="lg" className="h-10 rounded-xl px-5">
            Cari
          </Button>
        </form>

        {!q ? (
          <div className="flex flex-wrap justify-center gap-2">
            {QUICK_CATEGORIES.map((c) => (
              <Link
                key={c}
                href={`/wiki?category=${c}`}
                className="rounded-full border bg-background px-3 py-1 text-sm text-muted-foreground transition-colors hover:border-foreground/20 hover:text-foreground"
              >
                {CATEGORY_LABELS[c]}
              </Link>
            ))}
            <Link
              href="/chat/new"
              className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/5 px-3 py-1 text-sm font-medium text-primary transition-colors hover:bg-primary/10"
            >
              <Sparkles className="size-3.5" />
              Tanya AI
            </Link>
          </div>
        ) : null}
      </section>

      {q ? (
        <section className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {items.length ? `${items.length} hasil untuk “${q}”` : `Tidak ada hasil untuk “${q}”.`}
          </p>
          <ArticleList
            items={items}
            empty={
              <div className="space-y-1">
                <p className="font-medium text-foreground">Belum ada solusi yang terdokumentasi.</p>
                <p>Coba kata kunci lain, atau troubleshoot bersama AI.</p>
                <Button asChild className="mt-3">
                  <Link href={`/chat/new?q=${encodeURIComponent(q)}`}>
                    <MessageSquare />
                    Tanya AI
                  </Link>
                </Button>
              </div>
            }
          />
          {items.length ? (
            <p className="text-center text-sm text-muted-foreground">
              Tidak menemukan solusi yang cocok?{" "}
              <Link
                href={`/chat/new?q=${encodeURIComponent(q)}`}
                className="font-medium text-foreground underline underline-offset-4"
              >
                Tanya AI
              </Link>
            </p>
          ) : null}
        </section>
      ) : (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-muted-foreground">Terakhir diperbarui</h2>
            <Link href="/wiki" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
              Semua wiki
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <ArticleList items={items} />
        </section>
      )}
    </div>
  );
}
