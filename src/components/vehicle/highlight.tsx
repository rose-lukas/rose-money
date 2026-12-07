import { highlightSegments } from "@/lib/vehicle/history";

/**
 * Renders `text` with every match of `query` wrapped in `<mark>` (UX §7). Not
 * colour-only: the mark is also bold, so it survives high-contrast modes.
 */
export function Highlight({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlightSegments(text, query).map((segment, index) =>
        segment.match ? (
          <mark
            key={index}
            className="rounded-sm bg-yellow-200 px-0.5 font-semibold text-foreground dark:bg-yellow-500/40"
          >
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        )
      )}
    </>
  );
}
