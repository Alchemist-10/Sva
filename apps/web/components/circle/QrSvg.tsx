"use client";

import { useMemo } from "react";
import { qrMatrix } from "@/lib/circle/qr";

// Four modules of white space around the code are required for phone cameras to read it.
const QUIET = 4;

// Drawn as inline SVG rects so no image is fetched and no data leaves the page.
export function QrSvg({ text, label }: { text: string; label: string }) {
  const matrix = useMemo(() => qrMatrix(text), [text]);
  const size = matrix.length + QUIET * 2;
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      style={{ display: "block", width: "100%", maxWidth: 220, height: "auto", color: "#000", background: "#fff" }}
    >
      <rect width={size} height={size} fill="#fff" />
      {matrix.flatMap((row, r) =>
        row.map((on, c) => (on ? <rect key={`${r}-${c}`} x={c + QUIET} y={r + QUIET} width={1} height={1} fill="currentColor" /> : null)),
      )}
    </svg>
  );
}
