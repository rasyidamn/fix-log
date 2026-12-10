"use client";

import { EyeOff, Loader2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import type { ArticleStatus, ArticleType } from "@/lib/constants";
import { moveArticleToTrash, unpublishArticle } from "@/server/actions/articles";

/** Tombol aksi di halaman detail artikel. */
export function ArticleActions({
  id,
  type,
  status,
}: {
  id: string;
  type: ArticleType;
  status: ArticleStatus;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const unpublish = () =>
    startTransition(async () => {
      const res = await unpublishArticle(id);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Artikel dikembalikan ke draf.");
    });

  const trash = () =>
    startTransition(async () => {
      const res = await moveArticleToTrash(id);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Artikel dipindahkan ke Sampah.");
      router.push(status === "draft" ? "/drafts" : type === "sop" ? "/sop" : "/wiki");
    });

  return (
    <>
      {status === "published" ? (
        <Button variant="outline" onClick={unpublish} disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <EyeOff />}
          Batalkan terbit
        </Button>
      ) : null}
      <Button variant="ghost" onClick={trash} disabled={pending} className="text-destructive hover:text-destructive">
        <Trash2 />
        Pindahkan ke Sampah
      </Button>
    </>
  );
}
