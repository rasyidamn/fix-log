"use client";

import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

export function RecentChatsMenu({
  chats,
  hasMore,
}: {
  chats: { id: string; title: string; status: "open" | "resolved" }[];
  hasMore: boolean;
}) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();

  if (!chats.length) {
    return <p className="px-2 py-1 text-xs text-sidebar-foreground/60">Belum ada chat.</p>;
  }

  return (
    <SidebarMenu>
      {chats.map((c) => (
        <SidebarMenuItem key={c.id}>
          <SidebarMenuButton asChild size="sm" isActive={pathname === `/chat/${c.id}`} title={c.title}>
            <Link href={`/chat/${c.id}`} onClick={() => setOpenMobile(false)}>
              <span className="truncate">{c.title}</span>
              {c.status === "resolved" ? (
                <CheckCircle2 className="ml-auto text-emerald-600 dark:text-emerald-400" aria-label="Selesai" />
              ) : null}
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
      {hasMore ? (
        <SidebarMenuItem>
          <SidebarMenuButton asChild size="sm" className="text-sidebar-foreground/70">
            <Link href="/chat" onClick={() => setOpenMobile(false)}>
              Lihat semua chat…
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ) : null}
    </SidebarMenu>
  );
}
