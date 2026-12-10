"use client";

import { Loader2, RotateCcw, Trash2 } from "lucide-react";
import { useTransition } from "react";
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
import type { ActionResult } from "@/lib/action-result";

/** Tombol Pulihkan & Hapus permanen untuk satu item di Sampah. */
export function TrashItemActions({
  label,
  restore,
  destroy,
  destroyWarning,
}: {
  label: string;
  restore: () => Promise<ActionResult>;
  destroy: () => Promise<ActionResult>;
  destroyWarning?: string;
}) {
  const [pending, startTransition] = useTransition();

  const run = (fn: () => Promise<ActionResult>, success: string) =>
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) return void toast.error(res.error);
      toast.success(success);
    });

  return (
    <div className="flex shrink-0 gap-2">
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() => run(restore, `"${label}" dipulihkan.`)}
      >
        {pending ? <Loader2 className="animate-spin" /> : <RotateCcw />}
        Pulihkan
      </Button>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="ghost" size="sm" disabled={pending} className="text-destructive hover:text-destructive">
            <Trash2 />
            Hapus permanen
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus permanen?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{label}&rdquo; akan dihapus selamanya dan tidak bisa dipulihkan.
              {destroyWarning ? ` ${destroyWarning}` : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => run(destroy, `"${label}" dihapus permanen.`)}
            >
              Hapus permanen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
