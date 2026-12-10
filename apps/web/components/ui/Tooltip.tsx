"use client";

import { cloneElement, useId, useState } from "react";

type Props = {
  label: string;
  children: React.ReactElement<{ "aria-describedby"?: string }>;
};

// Extra detail only. Never put a warning or a required instruction in a tooltip: it is hidden on
// touch, and screen readers read it only when the trigger is focused.
export function Tooltip({ label, children }: Props) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span
      className="tooltip-wrap"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          setOpen(false);
        }
      }}
    >
      {cloneElement(children, { "aria-describedby": open ? id : undefined })}
      {open && (
        <span id={id} role="tooltip" className="tooltip">
          {label}
        </span>
      )}
    </span>
  );
}
