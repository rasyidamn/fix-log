"use client";

import { Check, ChevronDown, Loader2, Send, Sparkles, Undo2, X } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import { Markdown } from "@/components/chat/markdown";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { ArticleAssistInput, ArticleChanges, ArticleRevision } from "@/lib/ai/article-assist";
import { CATEGORY_LABELS, type ArticleCategory } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { assistArticle } from "@/server/actions/article-assistant";

const QUICK_ACTIONS = [
  { label: "Rapikan bahasa", instruction: "Rapikan bahasa dan format seluruh artikel tanpa mengubah isi teknis." },
  {
    label: "Cek kelengkapan",
    instruction: "Periksa kelengkapan dan kejelasan artikel ini. Jangan ubah apa pun, tulis temuan saja.",
  },
  {
    label: "Samarkan data sensitif",
    instruction: "Samarkan data sensitif (password, token, IP internal, nama user/komputer asli).",
  },
  { label: "Buat keywords", instruction: "Buat keywords pencarian yang tepat untuk artikel ini." },
];

type Field = keyof ArticleChanges;

const FIELD_LABELS: Record<Field, string> = {
  title: "Judul",
  category: "Kategori",
  symptoms: "Gejala",
  cause: "Penyebab",
  solution: "Solusi",
  failedAttempts: "Sudah dicoba",
  keywords: "Keywords",
};
const FIELD_ORDER: Field[] = ["title", "category", "symptoms", "cause", "solution", "failedAttempts", "keywords"];
const RICH: Field[] = ["symptoms", "cause", "solution"];

type Proposal = ArticleRevision & { before: ArticleAssistInput; applied: Field[] };

/**
 * Asisten AI di editor artikel: user memberi instruksi, AI mengusulkan revisi, user
 * meninjau sebelum/sesudah lalu menerapkan per field. Tidak ada yang tersimpan otomatis.
 */
export function ArticleAssistant({
  articleId,
  isPublished,
  getCurrent,
  onApply,
  canUndo,
  onUndo,
}: {
  articleId?: string;
  isPublished: boolean;
  /** Isi form saat ini (gejala/penyebab/solusi sebagai Markdown). */
  getCurrent: () => ArticleAssistInput;
  onApply: (changes: ArticleChanges) => void;
  /** Ada perubahan AI yang bisa dibatalkan. */
  canUndo: boolean;
  onUndo: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [pending]);

  const ask = () => {
    const text = instruction.trim();
    if (!text || pending) return;
    const before = getCurrent();
    setError(null);
    setElapsed(0);
    startTransition(async () => {
      const res = await assistArticle({ articleId, instruction: text, current: before });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setProposal({ ...res.data, before, applied: [] });
    });
  };

  const fields = proposal ? FIELD_ORDER.filter((f) => proposal.changes[f] !== undefined) : [];
  const remaining = proposal ? fields.filter((f) => !proposal.applied.includes(f)) : [];

  const apply = (only: Field[]) => {
    if (!proposal || !only.length) return;
    const changes: ArticleChanges = {};
    for (const f of only) Object.assign(changes, { [f]: proposal.changes[f] });
    onApply(changes);
    setProposal({ ...proposal, applied: [...proposal.applied, ...only] });
    toast.success(
      isPublished
        ? "Diterapkan ke form. Tekan Simpan perubahan agar tayang."
        : "Diterapkan ke form. Jangan lupa simpan.",
    );
  };

  return (
    <section className="rounded-xl border bg-muted/30">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-left hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <span className="flex items-center gap-2">
          <Sparkles className="size-4 text-primary" />
          <span className="font-medium">Asisten AI</span>
          <span className="hidden text-sm text-muted-foreground sm:inline">
            Rapikan, lengkapi, atau periksa artikel. Usulan ditinjau dulu sebelum dipakai.
          </span>
        </span>
        <ChevronDown className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")} />
      </button>

      {open ? (
        <div className="space-y-4 border-t px-4 pt-3 pb-4">
          {isPublished ? (
            <p className="text-xs text-muted-foreground">
              Artikel ini sudah terbit. Usulan AI hanya mengubah form; perubahan baru tayang setelah Anda menekan{" "}
              <strong>Simpan perubahan</strong>.
            </p>
          ) : null}

          <div className="flex flex-wrap gap-1.5">
            {QUICK_ACTIONS.map((q) => (
              <Button
                key={q.label}
                type="button"
                variant="outline"
                size="sm"
                className="h-7 rounded-full text-xs"
                disabled={pending}
                onClick={() => setInstruction(q.instruction)}
              >
                {q.label}
              </Button>
            ))}
          </div>

          <div className="space-y-2">
            <Textarea
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  ask();
                }
              }}
              rows={2}
              maxLength={2000}
              disabled={pending}
              placeholder='Contoh: "Tambahkan langkah cek whoami /groups sebelum langkah 1" atau "Perjelas penyebabnya"'
              aria-label="Instruksi untuk Asisten AI"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                {articleId ? "AI juga membaca chat asal dan artikel terkait. " : ""}
                <kbd className="font-sans">Ctrl+Enter</kbd> kirim
              </span>
              <div className="flex gap-2">
                {canUndo ? (
                  <Button type="button" variant="ghost" size="sm" onClick={onUndo} disabled={pending}>
                    <Undo2 />
                    Batalkan perubahan AI
                  </Button>
                ) : null}
                <Button type="button" size="sm" onClick={ask} disabled={pending || !instruction.trim()}>
                  {pending ? <Loader2 className="animate-spin" /> : <Send />}
                  {pending ? `AI bekerja… ${elapsed > 0 ? `${elapsed} dtk` : ""}` : "Minta usulan"}
                </Button>
              </div>
            </div>
          </div>

          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          {proposal ? (
            <div className="space-y-3 rounded-lg border bg-background p-3">
              {proposal.notes ? <Markdown text={proposal.notes} className="text-sm" /> : null}
              {fields.length ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                    <span className="text-sm font-medium">Usulan perubahan ({fields.length} bagian)</span>
                    <div className="flex gap-2">
                      <Button type="button" variant="ghost" size="sm" onClick={() => setProposal(null)}>
                        <X />
                        Abaikan
                      </Button>
                      <Button type="button" size="sm" disabled={!remaining.length} onClick={() => apply(remaining)}>
                        <Check />
                        Terapkan semua
                      </Button>
                    </div>
                  </div>
                  <ul className="space-y-3">
                    {fields.map((f) => (
                      <ChangeRow
                        key={f}
                        field={f}
                        before={proposal.before}
                        after={proposal.changes}
                        applied={proposal.applied.includes(f)}
                        onApply={() => apply([f])}
                      />
                    ))}
                  </ul>
                </>
              ) : (
                <div className="flex justify-end border-t pt-3">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setProposal(null)}>
                    <X />
                    Tutup
                  </Button>
                </div>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function ChangeRow({
  field,
  before,
  after,
  applied,
  onApply,
}: {
  field: Field;
  before: ArticleAssistInput;
  after: ArticleChanges;
  applied: boolean;
  onApply: () => void;
}) {
  return (
    <li className="rounded-md border">
      <div className="flex items-center justify-between gap-2 border-b bg-muted/40 px-3 py-1.5">
        <span className="text-sm font-medium">{FIELD_LABELS[field]}</span>
        {applied ? (
          <span className="flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
            <Check className="size-3.5" />
            Diterapkan
          </span>
        ) : (
          <Button type="button" variant="outline" size="sm" className="h-7" onClick={onApply}>
            Terapkan
          </Button>
        )}
      </div>
      <div className="grid gap-px bg-border sm:grid-cols-2">
        <div className="bg-background p-3">
          <p className="mb-1 text-xs font-medium text-muted-foreground">Sebelum</p>
          <FieldValue field={field} value={before[field]} muted />
        </div>
        <div className="bg-background p-3">
          <p className="mb-1 text-xs font-medium text-primary">Sesudah</p>
          <FieldValue field={field} value={after[field]} />
        </div>
      </div>
    </li>
  );
}

function FieldValue({ field, value, muted }: { field: Field; value: unknown; muted?: boolean }) {
  const cls = cn("text-sm", muted && "text-muted-foreground");
  if (Array.isArray(value)) {
    return value.length ? (
      <div className="flex flex-wrap gap-1">
        {value.map((k: string) => (
          <Badge key={k} variant="outline">
            {k}
          </Badge>
        ))}
      </div>
    ) : (
      <p className={cn(cls, "italic")}>(kosong)</p>
    );
  }
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) return <p className={cn(cls, "italic")}>(kosong)</p>;
  if (field === "category") return <p className={cls}>{CATEGORY_LABELS[text as ArticleCategory] ?? text}</p>;
  if (RICH.includes(field)) return <Markdown text={text} className={cn(cls, muted && "opacity-80")} />;
  return <p className={cn(cls, "whitespace-pre-wrap")}>{text}</p>;
}
