import { FilePen, Link2, MessageSquare, Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { ArticleActions } from "@/components/articles/article-actions";
import { ArticleBadges } from "@/components/articles/article-badges";
import { RichText } from "@/components/articles/rich-text";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { isDocEmpty, textToDoc } from "@/lib/tiptap";
import { getArticle, getRelatedArticles } from "@/server/queries/articles";

export async function generateMetadata({ params }: PageProps<"/articles/[id]">): Promise<Metadata> {
  const { id } = await params;
  const article = await getArticle(id);
  return { title: article?.title ?? "Artikel tidak ditemukan" };
}

export default async function ArticlePage({ params }: PageProps<"/articles/[id]">) {
  const { id } = await params;
  const [article, related] = await Promise.all([getArticle(id), getRelatedArticles(id)]);
  if (!article) notFound();

  const isSop = article.type === "sop";
  const isDraft = article.status === "draft";

  return (
    <article className="mx-auto max-w-3xl space-y-8">
      {isDraft ? (
        <Alert>
          <FilePen />
          <AlertTitle>Ini masih draf</AlertTitle>
          <AlertDescription>
            <p>Draf belum muncul di wiki. Review isinya, perbaiki bila perlu, lalu terbitkan.</p>
            <Button asChild size="sm" className="mt-2">
              <Link href={`/articles/${article.id}/edit`}>Review & terbitkan</Link>
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      <header className="space-y-3">
        <ArticleBadges type={article.type} category={article.category} status={article.status} />
        <h1 className="text-3xl font-semibold tracking-tight">{article.title}</h1>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {article.author ? <span>Dibuat oleh {article.author.name}</span> : null}
          <span>
            Diperbarui {formatDateTime(article.updatedAt)}
            {article.updater ? ` oleh ${article.updater.name}` : ""}
          </span>
          {article.publishedAt ? <span>Terbit {formatDateTime(article.publishedAt)}</span> : null}
          {article.sourceChat && !article.sourceChat.deletedAt ? (
            <Link
              href={`/chat/${article.sourceChat.id}`}
              className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
            >
              <MessageSquare className="size-3.5" />
              Dari chat: {article.sourceChat.title}
            </Link>
          ) : null}
          {article.aiProvider ? (
            <span>
              Draf AI: {article.aiProvider}
              {article.aiModel ? ` · ${article.aiModel}` : ""}
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button asChild variant={isDraft ? "outline" : "default"}>
            <Link href={`/articles/${article.id}/edit`}>
              <Pencil />
              Edit
            </Link>
          </Button>
          <ArticleActions id={article.id} type={article.type} status={article.status} />
        </div>
      </header>

      {article.symptoms ? (
        <Section title="Gejala">
          <RichText doc={article.symptomsDoc ?? textToDoc(article.symptoms)} />
        </Section>
      ) : null}

      {article.cause ? (
        <Section title="Penyebab">
          <RichText doc={article.causeDoc ?? textToDoc(article.cause)} />
        </Section>
      ) : null}

      <Section title={isSop ? "Langkah prosedur" : "Solusi"}>
        {isDocEmpty(article.solution) ? (
          <p className="text-sm text-muted-foreground italic">Belum diisi.</p>
        ) : (
          <RichText doc={article.solution} />
        )}
      </Section>

      {article.failedAttempts ? (
        <Section title="Sudah dicoba tapi tidak berhasil" muted>
          <TextBlock text={article.failedAttempts} />
        </Section>
      ) : null}

      {related.length ? (
        <Section title="Artikel terkait">
          <p className="mb-3 text-sm text-muted-foreground">
            Gejala serupa, penyebab bisa berbeda. Bandingkan bila langkah di atas tidak menyelesaikan masalah.
          </p>
          <ul className="space-y-2">
            {related.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/articles/${r.id}`}
                  className="group flex flex-col gap-0.5 rounded-lg border px-4 py-3 transition-colors hover:bg-muted/50"
                >
                  <span className="flex items-center gap-2 text-sm font-medium group-hover:underline">
                    <Link2 className="size-3.5 shrink-0 text-muted-foreground" />
                    {r.title}
                    {r.status === "draft" ? <Badge variant="secondary">Draf</Badge> : null}
                  </span>
                  {r.cause ? (
                    <span className="line-clamp-2 pl-5.5 text-xs text-muted-foreground">Penyebab: {r.cause}</span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {article.keywords.length ? (
        <div className="flex flex-wrap gap-1.5 border-t pt-6">
          {article.keywords.map((k) => (
            <Badge key={k} variant="outline" asChild>
              <Link href={`/?q=${encodeURIComponent(k)}`}>#{k}</Link>
            </Badge>
          ))}
        </div>
      ) : null}
    </article>
  );
}

function Section({ title, children, muted }: { title: string; children: ReactNode; muted?: boolean }) {
  return (
    <section className={muted ? "rounded-lg border bg-muted/40 p-4" : undefined}>
      <h2 className="mb-2 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** Teks polos multi-baris; baris berawalan "- " ditampilkan sebagai poin. */
function TextBlock({ text }: { text: string }) {
  const lines = text.split("\n");
  const isList = lines.every((l) => !l.trim() || /^\s*[-•*]\s+/.test(l));
  if (isList) {
    return (
      <ul className="list-disc space-y-1 pl-5 text-sm">
        {lines.filter((l) => l.trim()).map((l, i) => (
          <li key={i}>{l.replace(/^\s*[-•*]\s+/, "")}</li>
        ))}
      </ul>
    );
  }
  return <p className="text-sm whitespace-pre-wrap">{text}</p>;
}
