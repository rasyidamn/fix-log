import type { Metadata } from "next";

import { ArticleIndex } from "@/components/articles/article-index";

export const metadata: Metadata = { title: "SOP" };

export default function Page({ searchParams }: PageProps<"/sop">) {
  return <ArticleIndex variant={"sop"} searchParams={searchParams} />;
}
