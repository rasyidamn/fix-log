import type { Metadata } from "next";

import { ChatShell } from "@/components/chat/chat-shell";
import { ChatView } from "@/components/chat/chat-view";
import { getAIStatus } from "@/lib/ai";
import { requireUser } from "@/server/auth/dal";

export const metadata: Metadata = { title: "Chat baru" };

export default async function NewChatPage({ searchParams }: PageProps<"/chat/new">) {
  await requireUser();
  const { q } = await searchParams;
  const status = getAIStatus();
  const initialInput = typeof q === "string" ? q.slice(0, 2000) : "";

  return (
    <ChatShell>
      <ChatView
        key={initialInput}
        chatId={null}
        initialMessages={[]}
        initialInput={initialInput}
        aiProblem={status.ok ? null : status.errors.join("; ")}
      />
    </ChatShell>
  );
}
