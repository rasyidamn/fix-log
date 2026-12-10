"use client";

import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import { logout } from "@/server/actions/auth";

export function LogoutButton({ variant = "link" }: { variant?: "link" | "outline" }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant={variant}
      size="sm"
      className={variant === "link" ? "text-muted-foreground" : undefined}
      disabled={pending}
      onClick={() => startTransition(() => logout())}
    >
      {pending ? "Keluar…" : "Keluar"}
    </Button>
  );
}
