"use client";

import { Placeholder } from "@tiptap/extensions";
import { Markdown } from "@tiptap/markdown";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  Code,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Quote,
  Redo,
  SquareCode,
  Undo,
  type LucideIcon,
} from "lucide-react";
import { forwardRef, useImperativeHandle } from "react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import type { TiptapDoc } from "@/lib/tiptap";
import { cn } from "@/lib/utils";

type Props = {
  id?: string;
  value: TiptapDoc;
  onChange: (doc: TiptapDoc) => void;
  placeholder?: string;
  invalid?: boolean;
  /** Tinggi minimal area tulis (kelas Tailwind), mis. "min-h-24" untuk field pendek. */
  minHeight?: string;
};

/** Kendali editor dari luar (mis. usulan Asisten AI). Perubahan lewat sini bisa di-undo (Ctrl+Z). */
export type TiptapEditorHandle = {
  getMarkdown: () => string;
  setMarkdown: (markdown: string) => void;
  setDoc: (doc: TiptapDoc) => void;
};

export const TiptapEditor = forwardRef<TiptapEditorHandle, Props>(function TiptapEditor(
  { id, value, onChange, placeholder, invalid, minHeight = "min-h-48" },
  ref,
) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: { openOnClick: false, autolink: true },
      }),
      Placeholder.configure({ placeholder: placeholder ?? "Tulis di sini…" }),
      Markdown,
    ],
    content: value,
    editorProps: {
      attributes: {
        ...(id ? { id } : {}),
        class: cn("prose prose-sm max-w-none px-3 py-2 focus:outline-none dark:prose-invert", minHeight),
      },
    },
    onUpdate: ({ editor }) => onChange(editor.getJSON() as TiptapDoc),
  });

  useImperativeHandle(
    ref,
    () => ({
      getMarkdown: () => editor?.getMarkdown() ?? "",
      // setContent memicu onUpdate (state form ikut berubah) dan masuk riwayat undo.
      setMarkdown: (markdown) => void editor?.commands.setContent(markdown, { contentType: "markdown" }),
      setDoc: (doc) => void editor?.commands.setContent(doc),
    }),
    [editor],
  );

  return (
    <div
      aria-invalid={invalid || undefined}
      className={cn(
        "rounded-md border bg-background shadow-xs focus-within:ring-[3px] focus-within:ring-ring/50",
        invalid && "border-destructive",
      )}
    >
      {editor ? <Toolbar editor={editor} /> : <div className="h-10 border-b" />}
      <EditorContent editor={editor} />
    </div>
  );
});

function Toolbar({ editor }: { editor: Editor }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      code: e.isActive("code"),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      codeBlock: e.isActive("codeBlock"),
      quote: e.isActive("blockquote"),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  const chain = () => editor.chain().focus();
  const items: Array<
    | { icon: LucideIcon; label: string; active?: boolean; disabled?: boolean; run: () => void }
    | "sep"
  > = [
    { icon: Bold, label: "Tebal", active: state.bold, run: () => chain().toggleBold().run() },
    { icon: Italic, label: "Miring", active: state.italic, run: () => chain().toggleItalic().run() },
    { icon: Code, label: "Kode", active: state.code, run: () => chain().toggleCode().run() },
    "sep",
    { icon: Heading2, label: "Judul 2", active: state.h2, run: () => chain().toggleHeading({ level: 2 }).run() },
    { icon: Heading3, label: "Judul 3", active: state.h3, run: () => chain().toggleHeading({ level: 3 }).run() },
    "sep",
    { icon: ListOrdered, label: "Daftar bernomor", active: state.ordered, run: () => chain().toggleOrderedList().run() },
    { icon: List, label: "Daftar poin", active: state.bullet, run: () => chain().toggleBulletList().run() },
    { icon: SquareCode, label: "Blok kode / perintah", active: state.codeBlock, run: () => chain().toggleCodeBlock().run() },
    { icon: Quote, label: "Kutipan", active: state.quote, run: () => chain().toggleBlockquote().run() },
    "sep",
    { icon: Undo, label: "Urungkan", disabled: !state.canUndo, run: () => chain().undo().run() },
    { icon: Redo, label: "Ulangi", disabled: !state.canRedo, run: () => chain().redo().run() },
  ];

  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b p-1">
      {items.map((item, i) =>
        item === "sep" ? (
          <Separator key={i} orientation="vertical" className="mx-1 h-5" />
        ) : (
          <Button
            key={item.label}
            type="button"
            variant={item.active ? "secondary" : "ghost"}
            size="icon-sm"
            title={item.label}
            aria-label={item.label}
            aria-pressed={item.active}
            disabled={item.disabled}
            onClick={item.run}
          >
            <item.icon />
          </Button>
        ),
      )}
    </div>
  );
}
