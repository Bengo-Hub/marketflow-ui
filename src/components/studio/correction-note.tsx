import type { CreativeVersion } from "@/lib/api/creative";

/** What the team changed after the compliance gate held an ad back, line by line. */
export function CorrectionNote({ version }: { version: CreativeVersion }) {
  const changes = version.metadata?.correction?.changes ?? [];
  if (changes.length === 0) return null;
  return (
    <details className="mb-3 rounded-xl border p-3 text-sm" open={version.status === "ready" || version.status === "script_ready"}>
      <summary className="cursor-pointer font-medium">
        Your team corrected {changes.length === 1 ? "1 line" : `${changes.length} lines`}
      </summary>
      <ul className="mt-2 space-y-2">
        {changes.map((c) => (
          <li key={c.line}>
            <p className="text-xs text-muted-foreground first-letter:uppercase">{c.line}</p>
            <p className="break-words whitespace-pre-wrap text-muted-foreground">
              <span className="sr-only">Before: </span>
              <del>{c.before}</del>
            </p>
            <p className="break-words whitespace-pre-wrap">
              <span className="sr-only">After: </span>
              {c.after}
            </p>
          </li>
        ))}
      </ul>
    </details>
  );
}
