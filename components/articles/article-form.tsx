"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { ArticleAssistant } from "@/components/articles/article-assistant";
import { TiptapEditor, type TiptapEditorHandle } from "@/components/articles/tiptap-editor";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { FieldErrors } from "@/lib/action-result";
import type { ArticleAssistInput, ArticleChanges } from "@/lib/ai/article-assist";
import {
  ARTICLE_CATEGORIES,
  ARTICLE_TYPES,
  CATEGORY_LABELS,
  type ArticleCategory,
  type ArticleType,
} from "@/lib/constants";
import type { ArticleFormValues } from "@/lib/article-form";
import { cn } from "@/lib/utils";
import { parseKeywords } from "@/lib/validation/article";
import { saveArticle } from "@/server/actions/articles";

export function ArticleForm({
  initial,
  cancelHref,
}: {
  initial: ArticleFormValues;
  cancelHref: string;
}) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [keywordText, setKeywordText] = useState(initial.keywords.join(", "));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pending, startTransition] = useTransition();
  const [pendingIntent, setPendingIntent] = useState<"save" | "publish" | null>(null);

  const symptomsRef = useRef<TiptapEditorHandle>(null);
  const causeRef = useRef<TiptapEditorHandle>(null);
  const solutionRef = useRef<TiptapEditorHandle>(null);
  // Isi form sebelum perubahan AI pertama diterapkan (untuk "Batalkan perubahan AI").
  const [aiSnapshot, setAiSnapshot] = useState<{ values: ArticleFormValues; keywordText: string } | null>(null);
  const [highlighted, setHighlighted] = useState<string[]>([]);
  const highlightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isSop = values.type === "sop";
  const isPublished = initial.status === "published";

  const set = <K extends keyof ArticleFormValues>(key: K, value: ArticleFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const currentForAI = (): ArticleAssistInput => ({
    title: values.title,
    type: values.type,
    category: values.category,
    symptoms: symptomsRef.current?.getMarkdown() ?? "",
    cause: causeRef.current?.getMarkdown() ?? "",
    solution: solutionRef.current?.getMarkdown() ?? "",
    failedAttempts: values.failedAttempts,
    keywords: parseKeywords(keywordText),
  });

  const flash = (keys: string[]) => {
    setHighlighted(keys);
    if (highlightTimer.current) clearTimeout(highlightTimer.current);
    highlightTimer.current = setTimeout(() => setHighlighted([]), 2500);
  };

  const applyAI = (changes: ArticleChanges) => {
    setAiSnapshot((snap) => snap ?? { values, keywordText });
    if (changes.title !== undefined) set("title", changes.title);
    if (changes.category !== undefined) set("category", changes.category);
    if (changes.failedAttempts !== undefined) set("failedAttempts", changes.failedAttempts);
    if (changes.keywords !== undefined) setKeywordText(changes.keywords.join(", "));
    // Editor memperbarui state form lewat onChange.
    if (changes.symptoms !== undefined) symptomsRef.current?.setMarkdown(changes.symptoms);
    if (changes.cause !== undefined) causeRef.current?.setMarkdown(changes.cause);
    if (changes.solution !== undefined) solutionRef.current?.setMarkdown(changes.solution);
    flash(Object.keys(changes));
  };

  const undoAI = () => {
    if (!aiSnapshot) return;
    const prev = aiSnapshot.values;
    setValues((v) => ({ ...v, title: prev.title, category: prev.category, failedAttempts: prev.failedAttempts }));
    setKeywordText(aiSnapshot.keywordText);
    symptomsRef.current?.setDoc(prev.symptoms);
    causeRef.current?.setDoc(prev.cause);
    solutionRef.current?.setDoc(prev.solution);
    setAiSnapshot(null);
    flash([]);
    toast.success("Perubahan AI dibatalkan.");
  };

  /** Sorotan singkat pada field yang baru diubah AI. */
  const hl = (key: string) =>
    cn(
      "rounded-md transition-shadow duration-700",
      highlighted.includes(key) && "ring-2 ring-primary/50 ring-offset-4 ring-offset-background",
    );

  const submit = (intent: "save" | "publish") => {
    setPendingIntent(intent);
    startTransition(async () => {
      const result = await saveArticle(
        {
          id: values.id,
          title: values.title,
          type: values.type,
          category: values.category || undefined,
          symptoms: values.symptoms,
          cause: values.cause,
          solution: values.solution,
          failedAttempts: values.failedAttempts,
          keywords: parseKeywords(keywordText),
        },
        intent,
      );
      setPendingIntent(null);
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        toast.error(result.error);
        return;
      }
      if (!values.id) {
        // Form "artikel baru" dipertahankan Next (Activity) saat berpindah halaman:
        // kosongkan agar tidak tersimpan dua kali saat dibuka lagi.
        setValues(initial);
        setKeywordText(initial.keywords.join(", "));
      }
      setErrors({});
      setAiSnapshot(null);
      toast.success(
        intent === "publish"
          ? "Artikel diterbitkan ke wiki."
          : isPublished
            ? "Perubahan disimpan."
            : "Draf disimpan.",
      );
      router.push(`/articles/${result.data.id}`);
    });
  };

  const err = (key: string) =>
    errors[key] ? <FieldError>{errors[key]}</FieldError> : null;

  return (
    <form
      className="space-y-8"
      onSubmit={(e) => {
        e.preventDefault();
        submit("save");
      }}
    >
      <ArticleAssistant
        articleId={values.id}
        isPublished={isPublished}
        getCurrent={currentForAI}
        onApply={applyAI}
        canUndo={!!aiSnapshot}
        onUndo={undoAI}
      />

      <FieldGroup>
        <Field data-invalid={!!errors.title} className={hl("title")}>
          <FieldLabel htmlFor="title">Judul</FieldLabel>
          <Input
            id="title"
            value={values.title}
            onChange={(e) => set("title", e.target.value)}
            placeholder={
              isSop
                ? "Contoh: SOP Setup Laptop Karyawan Baru"
                : "Contoh: Outlook terus meminta password"
            }
            aria-invalid={!!errors.title}
          />
          {err("title")}
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.type}>
            <FieldLabel htmlFor="type">Tipe</FieldLabel>
            <Select value={values.type} onValueChange={(v) => set("type", v as ArticleType)}>
              <SelectTrigger id="type" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ARTICLE_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t === "wiki" ? "Wiki (solusi kasus)" : "SOP (prosedur standar)"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {err("type")}
          </Field>

          <Field data-invalid={!!errors.category} className={hl("category")}>
            <FieldLabel htmlFor="category">Kategori</FieldLabel>
            <Select
              value={values.category}
              onValueChange={(v) => set("category", v as ArticleCategory)}
            >
              <SelectTrigger id="category" className="w-full" aria-invalid={!!errors.category}>
                <SelectValue placeholder="Pilih kategori" />
              </SelectTrigger>
              <SelectContent>
                {ARTICLE_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {err("category")}
          </Field>
        </div>

        <Field data-invalid={!!errors.symptoms} className={hl("symptoms")}>
          <FieldLabel htmlFor="symptoms">
            Gejala {isSop ? <Optional /> : null}
          </FieldLabel>
          <TiptapEditor
            ref={symptomsRef}
            id="symptoms"
            value={values.symptoms}
            onChange={(doc) => set("symptoms", doc)}
            invalid={!!errors.symptoms}
            minHeight="min-h-24"
            placeholder="Apa yang dialami user? Tulis pesan error persis seperti yang muncul."
          />
          {err("symptoms")}
        </Field>

        <Field data-invalid={!!errors.cause} className={hl("cause")}>
          <FieldLabel htmlFor="cause">
            Penyebab {isSop ? <Optional /> : null}
          </FieldLabel>
          <TiptapEditor
            ref={causeRef}
            id="cause"
            value={values.cause}
            onChange={(doc) => set("cause", doc)}
            invalid={!!errors.cause}
            minHeight="min-h-20"
            placeholder="Akar masalahnya apa?"
          />
          {err("cause")}
        </Field>

        <Field data-invalid={!!errors.solution} className={hl("solution")}>
          <FieldLabel htmlFor="solution">{isSop ? "Langkah prosedur" : "Solusi"}</FieldLabel>
          <FieldDescription>
            {isSop
              ? "Tulis langkah-langkah prosedur secara berurutan."
              : "Hanya langkah yang terbukti berhasil. Gunakan daftar bernomor dan blok kode untuk perintah."}
          </FieldDescription>
          <TiptapEditor
            ref={solutionRef}
            id="solution"
            value={values.solution}
            onChange={(doc) => set("solution", doc)}
            invalid={!!errors.solution}
            placeholder={isSop ? "1. Langkah pertama…" : "1. Langkah yang berhasil…"}
          />
          {err("solution")}
        </Field>

        <Field data-invalid={!!errors.failedAttempts} className={hl("failedAttempts")}>
          <FieldLabel htmlFor="failedAttempts">
            Sudah dicoba tapi tidak berhasil <Optional />
          </FieldLabel>
          <Textarea
            id="failedAttempts"
            rows={3}
            value={values.failedAttempts}
            onChange={(e) => set("failedAttempts", e.target.value)}
            placeholder={"- Restart service Print Spooler\n- Install ulang driver"}
          />
          <FieldDescription>Membantu rekan lain tidak mengulang langkah yang sia-sia.</FieldDescription>
          {err("failedAttempts")}
        </Field>

        <Field data-invalid={!!errors.keywords} className={hl("keywords")}>
          <FieldLabel htmlFor="keywords">
            Keywords <Optional />
          </FieldLabel>
          <Input
            id="keywords"
            value={keywordText}
            onChange={(e) => setKeywordText(e.target.value)}
            placeholder="printer, 0x0000011b, print server"
          />
          <FieldDescription>Pisahkan dengan koma. Kode error dan istilah yang biasa dicari user.</FieldDescription>
          {err("keywords")}
        </Field>
      </FieldGroup>

      <div className="flex flex-wrap items-center gap-2 border-t pt-6">
        <Button type="submit" variant={isPublished ? "default" : "outline"} disabled={pending}>
          {pendingIntent === "save" ? <Loader2 className="animate-spin" /> : null}
          {isPublished ? "Simpan perubahan" : "Simpan draf"}
        </Button>
        {!isPublished ? (
          <Button type="button" disabled={pending} onClick={() => submit("publish")}>
            {pendingIntent === "publish" ? <Loader2 className="animate-spin" /> : null}
            Simpan & Terbitkan
          </Button>
        ) : null}
        <Button type="button" variant="ghost" asChild>
          <Link href={cancelHref}>Batal</Link>
        </Button>
      </div>
    </form>
  );
}

function Optional() {
  return <span className="font-normal text-muted-foreground">(opsional)</span>;
}
