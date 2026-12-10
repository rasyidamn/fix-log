export const ARTICLE_CATEGORIES = [
  "printer",
  "jaringan",
  "email",
  "akun_ad",
  "share_drive",
  "software",
  "hardware",
  "lainnya",
] as const;

export type ArticleCategory = (typeof ARTICLE_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<ArticleCategory, string> = {
  printer: "Printer",
  jaringan: "Jaringan",
  email: "Email",
  akun_ad: "Akun AD",
  share_drive: "Share Drive",
  software: "Software",
  hardware: "Hardware",
  lainnya: "Lainnya",
};

export const ARTICLE_TYPES = ["wiki", "sop"] as const;
export type ArticleType = (typeof ARTICLE_TYPES)[number];

export const TYPE_LABELS: Record<ArticleType, string> = {
  wiki: "Wiki",
  sop: "SOP",
};

export const ARTICLE_STATUSES = ["draft", "published"] as const;
export type ArticleStatus = (typeof ARTICLE_STATUSES)[number];

export const STATUS_LABELS: Record<ArticleStatus, string> = {
  draft: "Draf",
  published: "Terbit",
};

export const CHAT_STATUS_LABELS = {
  open: "Berjalan",
  resolved: "Selesai",
} as const;
