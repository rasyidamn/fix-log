import type { Metadata } from "next";

import { ArticleBadges } from "@/components/articles/article-badges";
import { PageHeader } from "@/components/layout/page-header";
import { TrashItemActions } from "@/components/trash/trash-item-actions";
import { formatDateTime } from "@/lib/format";
import { deleteArticlePermanently, restoreArticle } from "@/server/actions/articles";
import { deleteChatPermanently, restoreChat } from "@/server/actions/chats";
import { listTrashedArticles } from "@/server/queries/articles";
import { listTrashedChats } from "@/server/queries/chats";

export const metadata: Metadata = { title: "Sampah" };

export default async function TrashPage() {
  const [articles, chats] = await Promise.all([listTrashedArticles(), listTrashedChats()]);

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <PageHeader
        title="Sampah"
        description="Item yang dihapus disimpan di sini. Pulihkan bila keliru, atau hapus permanen."
      />

      <section className="space-y-3">
        <h2 className="font-semibold">Artikel ({articles.length})</h2>
        {articles.length ? (
          <ul className="divide-y rounded-lg border">
            {articles.map((a) => (
              <li key={a.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1.5">
                  <p className="font-medium">{a.title}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <ArticleBadges type={a.type} category={a.category} status={a.status} />
                    {a.deletedAt ? (
                      <span className="text-xs text-muted-foreground">
                        Dihapus {formatDateTime(a.deletedAt)}
                      </span>
                    ) : null}
                  </div>
                </div>
                <TrashItemActions
                  label={a.title}
                  restore={restoreArticle.bind(null, a.id)}
                  destroy={deleteArticlePermanently.bind(null, a.id)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            Tidak ada artikel di Sampah.
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">Chat ({chats.length})</h2>
        {chats.length ? (
          <ul className="divide-y rounded-lg border">
            {chats.map((c) => (
              <li key={c.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="font-medium">{c.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.messageCount} pesan
                    {c.deletedAt ? ` · Dihapus ${formatDateTime(c.deletedAt)}` : ""}
                  </p>
                </div>
                <TrashItemActions
                  label={c.title}
                  restore={restoreChat.bind(null, c.id)}
                  destroy={deleteChatPermanently.bind(null, c.id)}
                  destroyWarning="Semua pesannya ikut terhapus. Artikel yang dibuat dari chat ini tetap ada."
                />
              </li>
            ))}
          </ul>
        ) : (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            Tidak ada chat di Sampah.
          </div>
        )}
      </section>
    </div>
  );
}
