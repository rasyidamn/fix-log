"use client";

import { Monitor } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { logoutOtherSessions, revokeSession } from "@/server/actions/auth";

type SessionItem = { id: string; current: boolean; userAgent: string | null; ip: string | null; createdAt: string; lastSeenAt: string };

/** Ringkasan user agent: "Chrome di Windows" dsb. */
function describeAgent(ua: string | null): string {
  if (!ua) return "Perangkat tidak dikenal";
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /curl/i.test(ua) ? "curl" : "Browser";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : null;
  return os ? `${browser} di ${os}` : browser;
}

export function SessionList({ sessions }: { sessions: SessionItem[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const others = sessions.filter((s) => !s.current).length;

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, success: string) =>
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error ?? "Gagal.");
      else {
        toast.success(success);
        router.refresh();
      }
    });

  return (
    <div className="space-y-3">
      <ul className="divide-y overflow-hidden rounded-xl border bg-card shadow-xs">
        {sessions.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-3 p-4">
            <Monitor className="size-5 text-muted-foreground" />
            <div className="min-w-0 flex-1 text-sm">
              <p className="flex items-center gap-2 font-medium">
                {describeAgent(s.userAgent)}
                {s.current ? <Badge variant="secondary">Sesi ini</Badge> : null}
              </p>
              <p className="text-xs text-muted-foreground">
                IP {s.ip ?? "?"} · login {formatDateTime(s.createdAt)} · aktif {formatDateTime(s.lastSeenAt)}
              </p>
            </div>
            {!s.current ? (
              <Button variant="outline" size="sm" disabled={pending} onClick={() => run(() => revokeSession(s.id), "Sesi dikeluarkan.")}>
                Keluarkan
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      {others ? (
        <Button variant="outline" disabled={pending} onClick={() => run(logoutOtherSessions, "Semua perangkat lain sudah dikeluarkan.")}>
          Keluar dari semua perangkat lain ({others})
        </Button>
      ) : null}
    </div>
  );
}
