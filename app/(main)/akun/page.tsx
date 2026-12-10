import { KeyRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { SessionList } from "@/components/auth/session-list";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/server/auth/dal";
import { listMySessions } from "@/server/queries/users";

export const metadata: Metadata = { title: "Akun" };

export default async function AccountPage() {
  const me = await requireUser();
  const sessions = await listMySessions();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Akun"
        description={`${me.name} · ${me.username}${me.role === "admin" ? " · Admin" : ""}`}
        actions={
          <Button asChild variant="outline">
            <Link href="/akun/password">
              <KeyRound />
              Ganti password
            </Link>
          </Button>
        }
      />
      <section className="space-y-3">
        <h2 className="font-semibold">Sesi login aktif</h2>
        <p className="text-sm text-muted-foreground">
          Perangkat/browser yang sedang login dengan akun Anda. Keluarkan yang tidak Anda kenali, lalu ganti password.
        </p>
        <SessionList
          sessions={sessions.map((s) => ({
            id: s.id,
            current: s.current,
            userAgent: s.userAgent,
            ip: s.ip,
            createdAt: s.createdAt.toISOString(),
            lastSeenAt: s.lastSeenAt.toISOString(),
          }))}
        />
      </section>
    </div>
  );
}
