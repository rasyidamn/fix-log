"use client";

import { MoreHorizontal, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { moveChatToTrash, renameChat, reopenChat } from "@/server/actions/chats";

export function ChatActions({
  chatId,
  title,
  resolved,
}: {
  chatId: string;
  title: string;
  resolved: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const rename = () => {
    const next = window.prompt("Judul chat", title);
    if (next === null || next.trim() === title) return;
    startTransition(async () => {
      const res = await renameChat(chatId, next);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Judul chat diperbarui.");
    });
  };

  const reopen = () =>
    startTransition(async () => {
      const res = await reopenChat(chatId);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Chat dibuka kembali.");
    });

  const trash = () =>
    startTransition(async () => {
      const res = await moveChatToTrash(chatId);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Chat dipindahkan ke Sampah.");
      router.push("/chat");
    });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" disabled={pending} aria-label="Aksi chat">
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={rename}>
          <Pencil />
          Ganti judul
        </DropdownMenuItem>
        {resolved ? (
          <DropdownMenuItem onSelect={reopen}>
            <RotateCcw />
            Buka kembali
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={trash}>
          <Trash2 />
          Pindahkan ke Sampah
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
