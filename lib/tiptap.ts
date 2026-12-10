/**
 * Utilitas dokumen Tiptap (ProseMirror JSON) tanpa dependensi editor,
 * sehingga bisa dipakai di server, seed, dan rangkuman AI.
 */

export type TiptapMark = { type: string; attrs?: Record<string, unknown> };

export type TiptapNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TiptapNode[];
  text?: string;
  marks?: TiptapMark[];
};

export type TiptapDoc = { type: "doc"; content: TiptapNode[] };

export const EMPTY_DOC: TiptapDoc = { type: "doc", content: [] };

function textNode(text: string): TiptapNode {
  return { type: "text", text };
}

/** Teks → node teks; bagian dalam `backtick` menjadi mark kode (mis. perintah CMD). */
function inlineNodes(text: string): TiptapNode[] {
  return text
    .split(/(`[^`]+`)/)
    .filter(Boolean)
    .map((part) =>
      part.length > 2 && part.startsWith("`") && part.endsWith("`")
        ? { type: "text", text: part.slice(1, -1), marks: [{ type: "code" }] }
        : textNode(part),
    );
}

export function paragraph(text: string): TiptapNode {
  return text
    ? { type: "paragraph", content: inlineNodes(text) }
    : { type: "paragraph" };
}

/** Daftar langkah → ordered list. */
export function orderedList(items: string[]): TiptapNode {
  return {
    type: "orderedList",
    attrs: { start: 1 },
    content: items.map((item) => ({
      type: "listItem",
      content: [paragraph(item)],
    })),
  };
}

/**
 * Teks polos (gejala/penyebab lama) → dokumen. Baris berawalan "- ", "* ", "• " menjadi
 * bullet list; baris lain menjadi paragraf; `backtick` menjadi kode.
 */
export function textToDoc(text: string | null | undefined): TiptapDoc {
  const content: TiptapNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (!bullets.length) return;
    content.push({
      type: "bulletList",
      content: bullets.map((b) => ({ type: "listItem", content: [paragraph(b)] })),
    });
    bullets = [];
  };
  for (const line of (text ?? "").split("\n")) {
    const bullet = line.match(/^\s*[-•*]\s+(.*)$/);
    if (bullet) {
      bullets.push(bullet[1].trim());
      continue;
    }
    flush();
    if (line.trim()) content.push(paragraph(line.trim()));
  }
  flush();
  return { type: "doc", content };
}

/** Isi dokumen, atau null bila kosong (untuk kolom opsional). */
export function docOrNull(doc: TiptapDoc): TiptapDoc | null {
  return isDocEmpty(doc) ? null : doc;
}

/** Langkah-langkah solusi → dokumen berisi satu ordered list. */
export function stepsToDoc(steps: string[], intro?: string): TiptapDoc {
  const content: TiptapNode[] = [];
  if (intro) content.push(paragraph(intro));
  const cleaned = steps.map((s) => s.trim()).filter(Boolean);
  if (cleaned.length) content.push(orderedList(cleaned));
  return { type: "doc", content };
}

const BLOCK_TYPES = new Set([
  "paragraph",
  "heading",
  "listItem",
  "codeBlock",
  "blockquote",
  "horizontalRule",
]);

/** Dokumen Tiptap → teks polos (untuk pencarian dan cuplikan). */
export function docToText(doc: TiptapDoc | null | undefined): string {
  if (!doc) return "";
  const parts: string[] = [];

  const walk = (node: TiptapNode) => {
    if (node.type === "text" && node.text) {
      parts.push(node.text);
      return;
    }
    if (node.type === "hardBreak") {
      parts.push("\n");
      return;
    }
    node.content?.forEach(walk);
    if (BLOCK_TYPES.has(node.type)) parts.push("\n");
  };

  doc.content.forEach(walk);
  return parts
    .join("")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function isDocEmpty(doc: TiptapDoc | null | undefined): boolean {
  return docToText(doc).length === 0;
}
