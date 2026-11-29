"use client";

import { useEffect, useId, useRef, useState } from "react";

/**
 * Long offer text: shows the first lines with a "Read more" button that opens the rest. The
 * button appears only when the text is longer than the clamp, so short text stays as it is.
 */
export function ReadMore({ children, className = "", lines = 5 }: { children: React.ReactNode; className?: string; lines?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setOverflows(el.scrollHeight - el.clientHeight > 2);
    check();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div>
      <div
        id={id}
        ref={ref}
        className={className}
        style={open ? undefined : { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: lines, overflow: "hidden" }}
      >
        {children}
      </div>
      {(overflows || open) && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((o) => !o)}
          className="mt-2 rounded-md text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          {open ? "Show less" : "Read more"}
        </button>
      )}
    </div>
  );
}
