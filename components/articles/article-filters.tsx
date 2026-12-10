"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ARTICLE_CATEGORIES, CATEGORY_LABELS } from "@/lib/constants";
import { cn } from "@/lib/utils";

export type FilterValues = {
  q?: string;
  type?: string;
  category?: string;
  status?: string;
};

const ALL = "all";

/**
 * Filter & pencarian untuk daftar artikel. Nilai saat ini dikirim dari server
 * (searchParams), perubahan ditulis kembali ke URL.
 */
export function ArticleFilters({
  basePath,
  current,
  showType = false,
  showStatus = false,
  className,
}: {
  basePath: string;
  current: FilterValues;
  showType?: boolean;
  showStatus?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [q, setQ] = useState(current.q ?? "");
  const [pending, startTransition] = useTransition();

  const go = (patch: FilterValues) => {
    const next = { ...current, q, ...patch };
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(next)) {
      if (v) params.set(k, v);
    }
    const qs = params.toString();
    startTransition(() => router.push(qs ? `${basePath}?${qs}` : basePath));
  };

  return (
    <div
      className={cn(
        "flex flex-col gap-2 sm:flex-row sm:items-center",
        pending && "opacity-70",
        className,
      )}
    >
      <form
        className="relative flex-1"
        onSubmit={(e) => {
          e.preventDefault();
          go({ q: q.trim() || undefined });
        }}
      >
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Cari judul, gejala, pesan error…"
          className="pl-8"
          aria-label="Cari artikel"
        />
      </form>

      <Select
        value={current.category ?? ALL}
        onValueChange={(v) => go({ category: v === ALL ? undefined : v })}
      >
        <SelectTrigger className="w-full sm:w-44" aria-label="Kategori">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Semua kategori</SelectItem>
          {ARTICLE_CATEGORIES.map((c) => (
            <SelectItem key={c} value={c}>
              {CATEGORY_LABELS[c]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {showType ? (
        <Select
          value={current.type ?? ALL}
          onValueChange={(v) => go({ type: v === ALL ? undefined : v })}
        >
          <SelectTrigger className="w-full sm:w-32" aria-label="Tipe">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Semua tipe</SelectItem>
            <SelectItem value="wiki">Wiki</SelectItem>
            <SelectItem value="sop">SOP</SelectItem>
          </SelectContent>
        </Select>
      ) : null}

      {showStatus ? (
        <Select
          value={current.status ?? "published"}
          onValueChange={(v) => go({ status: v === "published" ? undefined : v })}
        >
          <SelectTrigger className="w-full sm:w-36" aria-label="Status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="published">Terbit</SelectItem>
            <SelectItem value="draft">Draf</SelectItem>
            <SelectItem value={ALL}>Semua status</SelectItem>
          </SelectContent>
        </Select>
      ) : null}
    </div>
  );
}
