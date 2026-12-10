import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { LogoutButton } from "@/components/auth/logout-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/server/auth/dal";

export const metadata: Metadata = { title: "Ganti password" };

export default function ChangePasswordPage() {
  return (
    <Suspense fallback={<Card className="h-96" />}>
      <ChangePasswordCard />
    </Suspense>
  );
}

async function ChangePasswordCard() {
  const user = await requireUser({ allowPasswordChange: true });
  const forced = user.mustChangePassword;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{forced ? "Buat password baru" : "Ganti password"}</CardTitle>
        <CardDescription>
          {forced
            ? `Halo ${user.name}, akun Anda memakai password sementara. Ganti dulu sebelum melanjutkan.`
            : "Setelah diganti, sesi Anda di perangkat lain akan dikeluarkan."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ChangePasswordForm forced={forced} />
        <div className="text-center text-sm">
          {forced ? (
            <LogoutButton />
          ) : (
            <Link href="/akun" className="text-muted-foreground hover:text-foreground">
              Kembali ke Akun
            </Link>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
