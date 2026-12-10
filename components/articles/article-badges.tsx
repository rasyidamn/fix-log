import { Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  TYPE_LABELS,
  type ArticleCategory,
  type ArticleStatus,
  type ArticleType,
} from "@/lib/constants";

export function ArticleBadges({
  type,
  category,
  status,
  fromAI,
}: {
  type: ArticleType;
  category: ArticleCategory;
  status?: ArticleStatus;
  fromAI?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Badge variant={type === "sop" ? "default" : "secondary"}>{TYPE_LABELS[type]}</Badge>
      <Badge variant="outline">{CATEGORY_LABELS[category]}</Badge>
      {status === "draft" ? (
        <Badge className="bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {STATUS_LABELS.draft}
        </Badge>
      ) : null}
      {fromAI && status === "draft" ? (
        <Badge variant="outline" className="gap-1">
          <Sparkles className="size-3" />
          Draf AI
        </Badge>
      ) : null}
    </div>
  );
}
