import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { LoginForm } from "@/components/auth/login-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { safeNextPath } from "@/lib/auth-constants";
import { getCurrentUser } from "@/server/auth/dal";

export const metadata: Metadata = { title: "Masuk" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Masuk</CardTitle>
        <CardDescription>Gunakan akun FixLog dari admin tim IT.</CardDescription>
      </CardHeader>
      <CardContent>
        <Suspense fallback={<LoginForm next="/" />}>
          <LoginGate searchParams={searchParams} />
        </Suspense>
      </CardContent>
    </Card>
  );
}

/** Sudah login → langsung ke tujuan; belum → form login. */
async function LoginGate({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { next } = await searchParams;
  const target = safeNextPath(typeof next === "string" ? next : null);
  const user = await getCurrentUser();
  if (user) redirect(user.mustChangePassword ? "/akun/password" : target);
  return <LoginForm next={target} />;
}
