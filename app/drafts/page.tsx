import type { Metadata } from "next";

import { ArticleIndex } from "@/components/articles/article-index";

export const metadata: Metadata = { title: "Draf" };

export default function Page({ searchParams }: PageProps<"/drafts">) {
  return <ArticleIndex variant={"drafts"} searchParams={searchParams} />;
}
