import { MessageSquarePlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CHAT_STATUS_LABELS } from "@/lib/constants";
import { formatDateTime } from "@/lib/format";
import { listChats } from "@/server/queries/chats";

export const metadata: Metadata = { title: "Chat" };

export default async function ChatListPage() {
  const chats = await listChats();

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Chat"
        description="Troubleshooting bersama AI. Setelah kasus selesai, jadikan dokumentasi agar tersimpan di wiki."
        actions={
          <Button asChild>
            <Link href="/chat/new">
              <MessageSquarePlus />
              Chat baru
            </Link>
          </Button>
        }
      />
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
