import { Suspense } from "react";

import { AIStatus } from "@/components/layout/ai-status";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { RecentChats } from "@/components/layout/recent-chats";
import { UserMenu } from "@/components/layout/user-menu";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";

/** Halaman yang butuh login: sidebar + konten. Data user dibaca di Suspense (Cache Components). */
export default function MainLayout({ children }: LayoutProps<"/">) {
  return (
    <SidebarProvider>
      <AppSidebar
        recentChats={
          <Suspense fallback={<div className="h-24" />}>
            <RecentChats />
          </Suspense>
        }
        footer={
          <Suspense fallback={<div className="h-14" />}>
            <AIStatus />
          </Suspense>
        }
        account={
          <Suspense fallback={<div className="h-12" />}>
            <UserMenu />
          </Suspense>
        }
      />
      <SidebarInset>
        <header className="sticky top-0 z-10 flex h-12 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur md:hidden">
          <SidebarTrigger />
          <span className="font-semibold">FixLog</span>
        </header>
        <div className="flex-1 p-6 md:p-8">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
