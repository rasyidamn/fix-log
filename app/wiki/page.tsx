import type { Metadata } from "next";

import { ArticleIndex } from "@/components/articles/article-index";

export const metadata: Metadata = { title: "Wiki" };

export default function Page({ searchParams }: PageProps<"/wiki">) {
  return <ArticleIndex variant={"wiki"} searchParams={searchParams} />;
}
