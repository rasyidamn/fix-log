"use client";

import { AlertTriangle, FilePen, FileText, Loader2, RefreshCw, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ArticleStatus } from "@/lib/constants";
import { makeDocumentation } from "@/server/actions/documentation";

/**
 * Tombol "Jadikan Dokumentasi" di halaman chat.
 * - Belum ada artikel → rangkum chat menjadi draf, lalu buka halaman review.
 * - Sudah ada draf    → "Lihat draf" + "Buat ulang draf" (menimpa, dengan konfirmasi).
 * - Sudah terbit      → "Lihat artikel" saja (artikel terbit tidak ditimpa AI).
 */
export function MakeDocButton({
  chatId,
  article,
  disabled,
}: {
  chatId: string;
  article: { id: string; status: ArticleStatus } | null;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [regenerate, setRegenerate] = useState(false);

  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [pending]);

  const run = (regen: boolean) => {
    setRegenerate(regen);
    setError(null);
    setElapsed(0);
    setOpen(true);
    startTransition(async () => {
      const res = await makeDocumentation(chatId, { regenerate: regen });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setOpen(false);
      toast.success(
        res.data.existing
          ? "Chat ini sudah punya artikel, membuka artikelnya."
          : "Draf dibuat. Review isinya sebelum diterbitkan.",
      );
      router.push(`/articles/${res.data.articleId}/edit`);
    });
  };

  const progress = (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Tidak bisa ditutup selama AI bekerja.
        if (!pending) setOpen(next);
      }}
    >
      <DialogContent showCloseButton={!pending}>
        <DialogHeader>
          <DialogTitle>{regenerate ? "Membuat ulang draf" : "Jadikan Dokumentasi"}</DialogTitle>
          <DialogDescription>
            Chat ditandai selesai, lalu AI merangkum percakapan menjadi draf artikel wiki. Draf tidak langsung
            terbit: Anda akan me-review-nya terlebih dahulu.
          </DialogDescription>
        </DialogHeader>
        {pending ? (
          <div className="flex items-center gap-3 rounded-md border bg-muted/40 p-4 text-sm" role="status">
            <Loader2 className="size-5 animate-spin" />
            <span>
              AI sedang merangkum percakapan… {elapsed > 0 ? `${elapsed} dtk` : ""}
            </span>
          </div>
        ) : error ? (
          <div className="flex gap-3 rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm">
            <AlertTriangle className="size-5 shrink-0 text-destructive" />
            <div className="space-y-1">
              <p className="font-medium text-destructive">Draf gagal dibuat</p>
              <p>{error}</p>
              <p className="text-muted-foreground">Chat tetap tersimpan dan sudah ditandai selesai.</p>
            </div>
          </div>
        ) : null}
        {!pending && error ? (
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Tutup
            </Button>
            <Button onClick={() => run(regenerate)}>
              <RefreshCw />
              Coba lagi
            </Button>
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );

  if (article?.status === "published") {
    return (
      <Button asChild variant="outline" size="sm">
        <Link href={`/articles/${article.id}`} aria-label="Lihat artikel">
          <FileText />
          <span className="hidden sm:inline">Lihat artikel</span>
        </Link>
      </Button>
    );
  }

  if (article) {
    return (
      <>
        <Button asChild size="sm">
          <Link href={`/articles/${article.id}/edit`} aria-label="Lihat draf">
            <FilePen />
            <span className="hidden sm:inline">Lihat draf</span>
          </Link>
        </Button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" size="sm" disabled={pending || disabled} aria-label="Buat ulang draf">
              <RefreshCw />
              <span className="hidden sm:inline">Buat ulang draf</span>
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Buat ulang draf?</AlertDialogTitle>
              <AlertDialogDescription>
                AI akan merangkum ulang seluruh percakapan dan <strong>menimpa</strong> draf yang ada. Perubahan
                yang sudah Anda lakukan pada draf akan hilang.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Batal</AlertDialogCancel>
              <AlertDialogAction onClick={() => run(true)}>Buat ulang</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        {progress}
      </>
    );
  }

  return (
    <>
      <Button
        size="sm"
        onClick={() => run(false)}
        disabled={pending || disabled}
        aria-label="Jadikan Dokumentasi"
        title={disabled ? "Belum ada jawaban AI untuk dirangkum" : undefined}
      >
        {pending ? <Loader2 className="animate-spin" /> : <Sparkles />}
        <span className="hidden sm:inline">Jadikan Dokumentasi</span>
      </Button>
      {progress}
    </>
  );
}
