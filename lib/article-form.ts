import type { ArticleCategory, ArticleStatus, ArticleType } from "@/lib/constants";
import { EMPTY_DOC, type TiptapDoc } from "@/lib/tiptap";

/** Nilai form artikel (dipakai server untuk mengisi awal, dan client untuk state form). */
export type ArticleFormValues = {
  id?: string;
  title: string;
  type: ArticleType;
  category: ArticleCategory | "";
  symptoms: TiptapDoc;
  cause: TiptapDoc;
  solution: TiptapDoc;
  failedAttempts: string;
  keywords: string[];
  status: ArticleStatus;
};

export function emptyArticleValues(type: ArticleType): ArticleFormValues {
  return {
    title: "",
    type,
    category: "",
    symptoms: EMPTY_DOC,
    cause: EMPTY_DOC,
    solution: EMPTY_DOC,
    failedAttempts: "",
    keywords: [],
    status: "draft",
  };
}

