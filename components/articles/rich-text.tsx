import type { ReactNode } from "react";

import type { TiptapDoc, TiptapMark, TiptapNode } from "@/lib/tiptap";
import { cn } from "@/lib/utils";

/**
 * Render dokumen Tiptap menjadi elemen React (aman dipakai di Server Component).
 * Tidak memakai HTML mentah, jadi tidak ada risiko XSS dari isi artikel.
 */
export function RichText({ doc, className }: { doc: TiptapDoc; className?: string }) {
  return (
    <div className={cn("prose prose-sm max-w-none dark:prose-invert", className)}>
      {renderNodes(doc.content)}
    </div>
  );
}

function renderNodes(nodes: TiptapNode[] | undefined): ReactNode {
  return nodes?.map((node, i) => renderNode(node, i));
}

function safeHref(href: unknown): string | undefined {
  if (typeof href !== "string") return undefined;
  return /^(https?:|mailto:)/i.test(href) ? href : undefined;
}

function applyMark(child: ReactNode, mark: TiptapMark, key: number): ReactNode {
  switch (mark.type) {
    case "bold":
      return <strong key={key}>{child}</strong>;
    case "italic":
      return <em key={key}>{child}</em>;
    case "strike":
      return <s key={key}>{child}</s>;
    case "underline":
      return <u key={key}>{child}</u>;
    case "code":
      return <code key={key}>{child}</code>;
    case "link": {
      const href = safeHref(mark.attrs?.href);
      return href ? (
        <a key={key} href={href} target="_blank" rel="noopener noreferrer">
          {child}
        </a>
      ) : (
        child
      );
    }
    default:
      return child;
  }
}

function renderNode(node: TiptapNode, key: number): ReactNode {
  switch (node.type) {
    case "text":
      return (node.marks ?? []).reduce<ReactNode>(
        (acc, mark, i) => applyMark(acc, mark, i),
        node.text ?? "",
      );
    case "paragraph":
      return <p key={key}>{renderNodes(node.content)}</p>;
    case "heading": {
      const level = Number(node.attrs?.level ?? 2);
      const Tag = level <= 2 ? "h2" : level === 3 ? "h3" : "h4";
      return <Tag key={key}>{renderNodes(node.content)}</Tag>;
    }
    case "bulletList":
      return <ul key={key}>{renderNodes(node.content)}</ul>;
    case "orderedList":
      return (
        <ol key={key} start={Number(node.attrs?.start ?? 1)}>
          {renderNodes(node.content)}
        </ol>
      );
    case "listItem":
      return <li key={key}>{renderNodes(node.content)}</li>;
    case "blockquote":
      return <blockquote key={key}>{renderNodes(node.content)}</blockquote>;
    case "codeBlock":
      return (
        <pre key={key}>
          <code>{renderNodes(node.content)}</code>
        </pre>
      );
    case "horizontalRule":
      return <hr key={key} />;
    case "hardBreak":
      return <br key={key} />;
    default:
      return node.content ? <div key={key}>{renderNodes(node.content)}</div> : null;
  }
}
