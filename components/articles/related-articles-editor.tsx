"use client";

import { Link2, Link2Off, Loader2, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { linkArticles, suggestRelated, unlinkArticles, type RelatedSuggestion } from "@/server/actions/articles";
import type { RelatedArticle } from "@/server/queries/articles";

/**
 * Kelola "Artikel terkait" di halaman edit/review: tautan yang ada, saran otomatis
 * (artikel yang isinya mirip), dan pencarian manual.
 */
export function RelatedArticlesEditor({
  articleId,
  initialLinked,
}: {
  articleId: string;
  initialLinked: RelatedArticle[];
}) {
  const [linked, setLinked] = useState(initialLinked);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<RelatedSuggestion[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  // Saran otomatis saat kosong; hasil pencarian saat mengetik (ditunda sebentar).
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(
      async () => {
        setLoading(true);
        const res = await suggestRelated(articleId, query);
        if (cancelled) return;
        setLoading(false);
        if (res.ok) setItems(res.data.items);
        else toast.error(res.error);
      },
      query.trim() ? 300 : 0,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [articleId, query]);

  const link = (item: RelatedSuggestion) => {
    setBusyId(item.id);
    startTransition(async () => {
      const res = await linkArticles(articleId, item.id);
      setBusyId(null);
      if (!res.ok) return void toast.error(res.error);
      setLinked((prev) => [...prev, { id: item.id, title: item.title, type: item.type, status: item.status, cause: null }]);
      setItems((prev) => prev?.filter((i) => i.id !== item.id) ?? null);
      toast.success("Artikel ditautkan.");
    });
  };

  const unlink = (item: RelatedArticle) => {
    setBusyId(item.id);
    startTransition(async () => {
      const res = await unlinkArticles(articleId, item.id);
      setBusyId(null);
      if (!res.ok) return void toast.error(res.error);
      setLinked((prev) => prev.filter((i) => i.id !== item.id));
      toast.success("Tautan dilepas.");
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Artikel terkait</CardTitle>
        <CardDescription>
          Tautkan artikel dengan gejala serupa tapi penyebab berbeda, agar pembaca bisa membandingkan. Tautan
          berlaku dua arah dan langsung tersimpan.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {linked.length ? (
          <ul className="space-y-2">
            {linked.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
                <ArticleLabel item={item} />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busyId === item.id}
                  onClick={() => unlink(item)}
                  aria-label={`Lepas tautan ${item.title}`}
                >
                  {busyId === item.id ? <Loader2 className="animate-spin" /> : <Link2Off />}
                  Lepas
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Belum ada artikel yang ditautkan.</p>
        )}

        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari artikel lain untuk ditautkan…"
              aria-label="Cari artikel untuk ditautkan"
              className="pl-9"
            />
          </div>
          <p className="text-xs font-medium text-muted-foreground">
            {query.trim() ? "Hasil pencarian" : "Mungkin terkait (isinya mirip)"}
          </p>
          {loading && items === null ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <Loader2 className="size-4 animate-spin" />
              Mencari…
            </p>
          ) : items?.length ? (
            <ul className={loading ? "space-y-2 opacity-60" : "space-y-2"}>
              {items.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
                  <div className="min-w-0 space-y-0.5">
                    <ArticleLabel item={item} />
                    {item.snippet ? (
                      <p className="line-clamp-1 text-xs text-muted-foreground">{item.snippet.replace(/[⟦⟧]/g, "")}</p>
                    ) : null}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyId === item.id}
                    onClick={() => link(item)}
                    aria-label={`Tautkan ${item.title}`}
                  >
                    {busyId === item.id ? <Loader2 className="animate-spin" /> : <Link2 />}
                    Tautkan
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              {query.trim() ? "Tidak ada artikel yang cocok." : "Tidak ada artikel yang mirip."}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function ArticleLabel({ item }: { item: Pick<RelatedArticle, "id" | "title" | "status"> }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Link
        href={`/articles/${item.id}`}
        target="_blank"
        className="truncate text-sm font-medium underline-offset-4 hover:underline"
      >
        {item.title}
      </Link>
      {item.status === "draft" ? (
        <Badge variant="secondary" className="shrink-0">
          Draf
        </Badge>
      ) : null}
    </span>
  );
}
