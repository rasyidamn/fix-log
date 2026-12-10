"use client";

import { Loader2, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { FieldErrors } from "@/lib/action-result";
import { createUser, resetUserPassword, setUserActive } from "@/server/actions/users";

/** Password sementara acak, mudah dibacakan (tanpa 0/O/1/l). getRandomValues tersedia juga di HTTP LAN. */
function randomPassword(): string {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint32Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

function PasswordField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor="temp-password">Password sementara</FieldLabel>
      <div className="flex gap-2">
        <Input
          id="temp-password"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="font-mono"
          autoComplete="off"
          aria-invalid={!!error}
        />
        <Button type="button" variant="outline" onClick={() => onChange(randomPassword())}>
          Acak
        </Button>
      </div>
      {error ? (
        <FieldError>{error}</FieldError>
      ) : (
        <FieldDescription>Minimal 10 karakter. Sampaikan ke user; ia wajib menggantinya saat login.</FieldDescription>
      )}
    </Field>
  );
}

export function CreateUserDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pending, startTransition] = useTransition();

  const reset = () => {
    setUsername("");
    setName("");
    setPassword(randomPassword());
    setErrors({});
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) reset();
        setOpen(o);
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <UserPlus />
          Tambah user
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              const res = await createUser({ username, name, password });
              if (!res.ok) {
                setErrors(res.fieldErrors ?? {});
                if (!res.fieldErrors) toast.error(res.error);
                return;
              }
              toast.success(`User ${username.trim().toLowerCase()} dibuat. Password sementara: ${password}`, { duration: 15000 });
              setOpen(false);
              router.refresh();
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>Tambah user</DialogTitle>
            <DialogDescription>Semua user saat ini berperan Admin.</DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <Field data-invalid={!!errors.name}>
              <FieldLabel htmlFor="new-name">Nama</FieldLabel>
              <Input id="new-name" value={name} onChange={(e) => setName(e.target.value)} required aria-invalid={!!errors.name} />
              {errors.name ? <FieldError>{errors.name}</FieldError> : null}
            </Field>
            <Field data-invalid={!!errors.username}>
              <FieldLabel htmlFor="new-username">Username</FieldLabel>
              <Input
                id="new-username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoCapitalize="none"
                autoComplete="off"
                required
                aria-invalid={!!errors.username}
              />
              {errors.username ? (
                <FieldError>{errors.username}</FieldError>
              ) : (
                <FieldDescription>Huruf kecil, angka, titik, minus, garis bawah. Mis. nama login Windows.</FieldDescription>
              )}
            </Field>
            <PasswordField value={password} onChange={setPassword} error={errors.password} />
          </FieldGroup>
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : null}
              Simpan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function UserRowActions({ id, name, active }: { id: string; name: string; active: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex justify-end gap-2">
      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (o) {
            setPassword(randomPassword());
            setError(undefined);
          }
          setOpen(o);
        }}
      >
        <DialogTrigger asChild>
          <Button variant="outline" size="sm" disabled={!active}>
            Reset password
          </Button>
        </DialogTrigger>
        <DialogContent>
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              startTransition(async () => {
                const res = await resetUserPassword(id, password);
                if (!res.ok) {
                  setError(res.fieldErrors?.password ?? res.error);
                  return;
                }
                toast.success(`Password ${name} direset. Password sementara: ${password}`, { duration: 15000 });
                setOpen(false);
                router.refresh();
              });
            }}
          >
            <DialogHeader>
              <DialogTitle>Reset password {name}</DialogTitle>
              <DialogDescription>Semua sesi login {name} akan dikeluarkan dan ia wajib membuat password baru.</DialogDescription>
            </DialogHeader>
            <PasswordField value={password} onChange={setPassword} error={error} />
            <DialogFooter>
              <Button type="submit" disabled={pending}>
                {pending ? <Loader2 className="animate-spin" /> : null}
                Reset
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Button
        variant={active ? "ghost" : "outline"}
        size="sm"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const res = await setUserActive(id, !active);
            if (!res.ok) toast.error(res.error);
            else {
              toast.success(active ? `${name} dinonaktifkan dan dikeluarkan dari semua sesi.` : `${name} diaktifkan kembali.`);
              router.refresh();
            }
          })
        }
      >
        {active ? "Nonaktifkan" : "Aktifkan"}
      </Button>
    </div>
  );
}
