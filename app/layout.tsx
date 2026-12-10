import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import { Suspense } from "react";

import { AIStatus } from "@/components/layout/ai-status";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { RecentChats } from "@/components/layout/recent-chats";
import { ThemeProvider } from "@/components/layout/theme-provider";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

const geistSans = Geist({ variable: "--font-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "FixLog", template: "%s · FixLog" },
  description: "Wiki, SOP, dan chat troubleshooting AI untuk tim IT support.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${geistSans.variable} ${geistMono.variable} antialiased`} suppressHydrationWarning>
      <body>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <TooltipProvider>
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
              />
              <SidebarInset>
                <header className="sticky top-0 z-10 flex h-12 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur md:hidden">
                  <SidebarTrigger />
                  <span className="font-semibold">FixLog</span>
                </header>
                <div className="flex-1 p-6 md:p-8">{children}</div>
              </SidebarInset>
            </SidebarProvider>
            <Toaster richColors position="top-right" />
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
