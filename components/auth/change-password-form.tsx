"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { FieldErrors } from "@/lib/action-result";
import { changePassword } from "@/server/actions/auth";

export function ChangePasswordForm({ forced }: { forced: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const formEl = e.currentTarget;
        const form = new FormData(formEl);
        setError(null);
        setFieldErrors({});
        startTransition(async () => {
          const res = await changePassword({
            current: form.get("current"),
            next: form.get("next"),
            confirm: form.get("confirm"),
          });
          if (!res.ok) {
            setError(res.error);
            setFieldErrors(res.fieldErrors ?? {});
            return;
          }
          toast.success("Password berhasil diganti. Sesi di perangkat lain sudah dikeluarkan.");
          formEl.reset();
          router.push(forced ? "/" : "/akun");
          router.refresh();
        });
      }}
    >
      <FieldGroup>
        <Field data-invalid={!!fieldErrors.current}>
          <FieldLabel htmlFor="current">{forced ? "Password sementara dari admin" : "Password saat ini"}</FieldLabel>
          <Input id="current" name="current" type="password" autoComplete="current-password" required aria-invalid={!!fieldErrors.current} />
          {fieldErrors.current ? <FieldError>{fieldErrors.current}</FieldError> : null}
        </Field>
        <Field data-invalid={!!fieldErrors.next}>
          <FieldLabel htmlFor="next">Password baru</FieldLabel>
          <Input id="next" name="next" type="password" autoComplete="new-password" required minLength={10} aria-invalid={!!fieldErrors.next} />
          {fieldErrors.next ? <FieldError>{fieldErrors.next}</FieldError> : <FieldDescription>Minimal 10 karakter.</FieldDescription>}
        </Field>
        <Field data-invalid={!!fieldErrors.confirm}>
          <FieldLabel htmlFor="confirm">Ulangi password baru</FieldLabel>
          <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required aria-invalid={!!fieldErrors.confirm} />
          {fieldErrors.confirm ? <FieldError>{fieldErrors.confirm}</FieldError> : null}
        </Field>
      </FieldGroup>
      {error && !Object.keys(fieldErrors).length ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : null}
        Simpan password
      </Button>
    </form>
  );
}
