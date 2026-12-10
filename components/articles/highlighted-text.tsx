import { HIGHLIGHT_END, HIGHLIGHT_START } from "@/lib/search";

/** Menampilkan cuplikan ts_headline dengan <mark>, tanpa HTML mentah. */
export function HighlightedText({ text }: { text: string }) {
  const parts = text.split(HIGHLIGHT_START);
  return (
    <>
      {parts.map((part, i) => {
        if (i === 0) return <span key={i}>{part}</span>;
        const [marked, rest = ""] = part.split(HIGHLIGHT_END);
        return (
          <span key={i}>
            <mark className="rounded-sm bg-yellow-200/70 px-0.5 text-foreground dark:bg-yellow-500/30">
              {marked}
            </mark>
            {rest}
          </span>
        );
      })}
    </>
  );
}
