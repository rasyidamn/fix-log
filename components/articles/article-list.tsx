import Link from "next/link";
import type { ReactNode } from "react";

import { ArticleBadges } from "@/components/articles/article-badges";
import { HighlightedText } from "@/components/articles/highlighted-text";
import { formatDate } from "@/lib/format";
import type { ArticleListItem } from "@/server/queries/articles";

export function ArticleList({
  items,
  empty,
}: {
  items: ArticleListItem[];
  empty?: ReactNode;
}) {
  if (!items.length) {
    return (
      <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
        {empty ?? "Belum ada artikel."}
      </div>
    );
  }

  return (
    <ul className="divide-y overflow-hidden rounded-xl border bg-card shadow-xs">
      {items.map((item) => (
        <li key={item.id}>
          <Link
            href={`/articles/${item.id}`}
            className="group block space-y-2 p-4 transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="font-medium leading-snug transition-colors group-hover:text-primary">{item.title}</h3>
              <span className="shrink-0 text-xs text-muted-foreground">
                {formatDate(item.updatedAt)}
              </span>
            </div>
            <ArticleBadges type={item.type} category={item.category} status={item.status} fromAI={item.fromAI} />
            {item.snippet ? (
              <p className="line-clamp-2 text-sm text-muted-foreground">
                <HighlightedText text={item.snippet} />
              </p>
            ) : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}
