import { MessageSquarePlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CHAT_STATUS_LABELS } from "@/lib/constants";
import { formatDateTime } from "@/lib/format";
import { isAdmin, requireUser } from "@/server/auth/dal";
import { listChats } from "@/server/queries/chats";

export const metadata: Metadata = { title: "Chat" };

export default async function ChatListPage({ searchParams }: PageProps<"/chat">) {
  const me = await requireUser();
  const admin = isAdmin(me);
  const all = admin && (await searchParams).semua === "1";
  const chats = await listChats(all ? "all" : "mine");

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Chat"
        description={
          all
            ? "Semua chat dari semua user (hanya terlihat oleh admin)."
            : "Chat milik Anda. Setelah kasus selesai, jadikan dokumentasi agar tersimpan di wiki."
        }
        actions={
          <Button asChild>
            <Link href="/chat/new">
              <MessageSquarePlus />
              Chat baru
            </Link>
          </Button>
        }
      />
      {admin ? (
        <div className="inline-flex rounded-lg border bg-muted/40 p-0.5 text-sm">
          <Link
            href="/chat"
            aria-current={!all ? "page" : undefined}
            className="rounded-md px-3 py-1 text-muted-foreground aria-[current=page]:bg-background aria-[current=page]:text-foreground aria-[current=page]:shadow-xs"
          >
            Chat saya
          </Link>
          <Link
            href="/chat?semua=1"
            aria-current={all ? "page" : undefined}
            className="rounded-md px-3 py-1 text-muted-foreground aria-[current=page]:bg-background aria-[current=page]:text-foreground aria-[current=page]:shadow-xs"
          >
            Semua orang
          </Link>
        </div>
      ) : null}
      {chats.length ? (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card shadow-xs">
          {chats.map((c) => (
            <li key={c.id}>
              <Link href={`/chat/${c.id}`} className="group block space-y-1.5 p-4 transition-colors hover:bg-muted/40">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="font-medium leading-snug transition-colors group-hover:text-primary">{c.title}</h3>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatDateTime(c.updatedAt)}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Badge variant={c.status === "resolved" ? "secondary" : "outline"}>
                    {CHAT_STATUS_LABELS[c.status]}
                  </Badge>
                  <span>{c.messageCount} pesan</span>
                  {all ? <span>· {c.ownerName ?? "Tanpa pemilik"}</span> : null}
                </div>
                {c.lastMessage ? (
                  <p className="line-clamp-1 text-sm text-muted-foreground">{c.lastMessage}</p>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          Belum ada chat. Klik <span className="font-medium text-foreground">Chat baru</span> untuk mulai troubleshooting.
        </div>
      )}
    </div>
  );
}
