import { CheckCircle2 } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ChatActions } from "@/components/chat/chat-actions";
import { ChatShell } from "@/components/chat/chat-shell";
import { ChatView } from "@/components/chat/chat-view";
import { MakeDocButton } from "@/components/chat/make-doc-button";
import { Badge } from "@/components/ui/badge";
import { getAIStatus } from "@/lib/ai";
import { AI_ERROR_CODES, userMessage } from "@/lib/ai/errors";
import { CHAT_STATUS_LABELS } from "@/lib/constants";
import { formatDateTime } from "@/lib/format";
import { getChatArticle, getChatWithMessages, toMessageDTO } from "@/server/queries/chats";

export async function generateMetadata({ params }: PageProps<"/chat/[id]">): Promise<Metadata> {
  const { id } = await params;
  const chat = await getChatWithMessages(id);
  return { title: chat?.title ?? "Chat tidak ditemukan" };
}

export default async function ChatPage({ params, searchParams }: PageProps<"/chat/[id]">) {
  const [{ id }, { gagal }] = await Promise.all([params, searchParams]);
  const chat = await getChatWithMessages(id);
  if (!chat) notFound();

  const status = getAIStatus();
  const article = await getChatArticle(chat.id);
  const hasReply = chat.messages.some((m) => m.role === "assistant");
  const resolved = chat.status === "resolved";

  // ?gagal=<kode>: pesan pertama chat baru gagal dijawab AI (lihat ChatView).
  const errorCode = AI_ERROR_CODES.find((c) => c === gagal);
  const unanswered = chat.messages.at(-1)?.role === "user";
  const initialError =
    errorCode && unanswered && status.ok
      ? userMessage(errorCode, { provider: status.provider, model: status.model, timeoutMs: status.timeoutMs })
      : null;

  return (
    <ChatShell
      header={
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <h1 className="truncate text-sm font-medium sm:text-base" title={chat.title}>
              {chat.title}
            </h1>
            <Badge variant={resolved ? "secondary" : "outline"} className="shrink-0">
              {resolved ? <CheckCircle2 className="text-emerald-600 dark:text-emerald-400" /> : null}
              {CHAT_STATUS_LABELS[chat.status]}
            </Badge>
            <span className="hidden shrink-0 text-xs text-muted-foreground lg:inline">
              {formatDateTime(chat.createdAt)}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <MakeDocButton
              chatId={chat.id}
              article={article ? { id: article.id, status: article.status } : null}
              disabled={!hasReply}
            />
            <ChatActions chatId={chat.id} title={chat.title} resolved={resolved} />
          </div>
        </div>
      }
    >
      <ChatView
        // key: reset state bila berpindah ke chat lain
        key={chat.id}
        chatId={chat.id}
        initialMessages={chat.messages.map((m) => toMessageDTO(m, m.attachments))}
        resolved={resolved}
        aiProblem={status.ok ? null : status.errors.join("; ")}
        initialError={initialError}
      />
    </ChatShell>
  );
}
