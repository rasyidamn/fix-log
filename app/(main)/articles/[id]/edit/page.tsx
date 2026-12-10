import { ExternalLink, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ArticleForm } from "@/components/articles/article-form";
import { PageHeader } from "@/components/layout/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { RelatedArticlesEditor } from "@/components/articles/related-articles-editor";
import { textToDoc } from "@/lib/tiptap";
import { getArticle, getRelatedArticles } from "@/server/queries/articles";

export const metadata: Metadata = { title: "Edit artikel" };

export default async function EditArticlePage({ params }: PageProps<"/articles/[id]/edit">) {
  const { id } = await params;
  const [article, related] = await Promise.all([getArticle(id), getRelatedArticles(id)]);
  if (!article) notFound();

  const isDraft = article.status === "draft";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={isDraft ? "Review draf" : "Edit artikel"}
        description={
          isDraft
            ? article.aiProvider
              ? "Draf ini dibuat AI dari percakapan. Periksa setiap bagian sebelum menerbitkan. Pastikan solusi hanya berisi langkah yang benar-benar berhasil."
              : "Periksa isi draf, lalu simpan atau terbitkan."
            : "Artikel ini sudah terbit. Perubahan langsung terlihat setelah disimpan."
        }
      />
      {isDraft && article.aiProvider ? (
        <Alert>
          <Sparkles />
          <AlertTitle>
            Draf dibuat AI ({article.aiProvider}
            {article.aiModel ? ` · ${article.aiModel}` : ""})
          </AlertTitle>
          <AlertDescription>
            <ul className="list-disc space-y-0.5 pl-4">
              <li>Pastikan <strong>Solusi</strong> hanya berisi langkah yang benar-benar berhasil.</li>
              <li>Pastikan pesan error di <strong>Gejala</strong> sama persis dengan yang muncul di layar.</li>
              <li>Hapus informasi yang tidak ada di percakapan atau data sensitif (password, IP publik, nama user).</li>
            </ul>
            {article.sourceChat && !article.sourceChat.deletedAt ? (
              <Link
                href={`/chat/${article.sourceChat.id}`}
                target="_blank"
                className="mt-2 inline-flex items-center gap-1 font-medium text-foreground underline underline-offset-4"
              >
                Lihat percakapan asal
                <ExternalLink className="size-3.5" />
              </Link>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}
      <ArticleForm
        cancelHref={`/articles/${article.id}`}
        initial={{
          id: article.id,
          title: article.title,
          type: article.type,
          category: article.category,
          symptoms: article.symptomsDoc ?? textToDoc(article.symptoms),
          cause: article.causeDoc ?? textToDoc(article.cause),
          solution: article.solution,
          failedAttempts: article.failedAttempts ?? "",
          keywords: article.keywords,
          status: article.status,
        }}
      />
      <RelatedArticlesEditor articleId={article.id} initialLinked={related} />
    </div>
  );
}
