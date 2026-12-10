import type { Metadata } from "next";

import { ArticleForm } from "@/components/articles/article-form";
import { emptyArticleValues } from "@/lib/article-form";
import { PageHeader } from "@/components/layout/page-header";
import { requireUser } from "@/server/auth/dal";

export const metadata: Metadata = { title: "Artikel baru" };

export default async function NewArticlePage({ searchParams }: PageProps<"/articles/new">) {
  await requireUser();
  const { type: rawType } = await searchParams;
  const type = rawType === "sop" ? "sop" : "wiki";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={type === "sop" ? "SOP baru" : "Artikel wiki baru"}
        description="Artikel baru disimpan sebagai draf sampai Anda menerbitkannya."
      />
      <ArticleForm key={type} initial={emptyArticleValues(type)} cancelHref={type === "sop" ? "/sop" : "/wiki"} />
    </div>
  );
}
