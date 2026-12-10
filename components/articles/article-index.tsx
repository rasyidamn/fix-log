import { Plus } from "lucide-react";
import Link from "next/link";

import { ArticleFilters } from "@/components/articles/article-filters";
import { ArticleList } from "@/components/articles/article-list";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import type { ArticleType } from "@/lib/constants";
import { articleFiltersSchema } from "@/lib/validation/article";
import { searchArticles } from "@/server/queries/articles";

type RawSearchParams = Record<string, string | string[] | undefined>;

function first(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

/** Halaman daftar artikel untuk /wiki, /sop, dan /drafts. */
export async function ArticleIndex({
  variant,
  searchParams,
}: {
  variant: ArticleType | "drafts";
  searchParams: Promise<RawSearchParams>;
}) {
  const raw = await searchParams;
  const rawStatus = first(raw.status);
  const filters = articleFiltersSchema.parse({
    q: first(raw.q),
    type: first(raw.type),
    category: first(raw.category),
    status: rawStatus === "all" ? undefined : rawStatus,
  });

  const isDrafts = variant === "drafts";
  const type = isDrafts ? filters.type : variant;
  // Di Wiki/SOP default-nya hanya artikel terbit; "all" = semua status.
  const status = isDrafts ? "draft" : rawStatus === "all" ? undefined : (filters.status ?? "published");

  const items = await searchArticles({ q: filters.q, type, category: filters.category, status });

  const config = {
    wiki: {
      title: "Wiki",
      description: "Solusi kasus troubleshooting yang sudah terbukti berhasil.",
      basePath: "/wiki",
    },
    sop: {
      title: "SOP",
      description: "Prosedur standar tim IT support.",
      basePath: "/sop",
    },
    drafts: {
      title: "Draf",
      description: "Draf dari AI atau tulisan manual yang menunggu review sebelum terbit.",
      basePath: "/drafts",
    },
  }[variant];

  const newType = isDrafts ? "wiki" : variant;
  const hasFilter = Boolean(filters.q || filters.category || (isDrafts && filters.type));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title={config.title}
        description={config.description}
        actions={
          <Button asChild>
            <Link href={`/articles/new?type=${newType}`}>
              <Plus />
              {variant === "sop" ? "SOP baru" : "Artikel baru"}
            </Link>
          </Button>
        }
      />
      <ArticleFilters
        // key: reset input pencarian saat URL berubah dari luar (mis. klik sidebar)
        key={JSON.stringify(raw)}
        basePath={config.basePath}
        current={{
          q: filters.q,
          category: filters.category,
          type: isDrafts ? filters.type : undefined,
          status: isDrafts ? undefined : rawStatus === "all" ? "all" : filters.status,
        }}
        showType={isDrafts}
        showStatus={!isDrafts}
      />
      <ArticleList
        items={items}
        empty={
          hasFilter
            ? "Tidak ada artikel yang cocok dengan pencarian/filter."
            : isDrafts
              ? "Tidak ada draf yang menunggu review."
              : "Belum ada artikel."
        }
      />
    </div>
  );
}
