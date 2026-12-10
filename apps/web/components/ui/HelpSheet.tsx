"use client";

import { useId, useState } from "react";
import { useT } from "@/lib/i18n/context";
import { Sheet } from "./Sheet";

export type HelpItem = { question: string; onAsk?: () => void };

type Props = {
  title?: string;
  items: readonly HelpItem[];
  onClose: () => void;
  children?: React.ReactNode;
};

// Focus return comes from Sheet (useReturnFocus), so closing this sheet restores the control that opened it.
export function HelpSheet({ title, items, onClose, children }: Props) {
  const t = useT();
  return (
    <Sheet title={title ?? t("ux.help.title")} onClose={onClose}>
      <ul className="help-sheet-list">
        {items.map((item) => (
          <li key={item.question} className="help-sheet-item">
            {item.onAsk ? (
              <button type="button" className="help-sheet-ask" onClick={item.onAsk}>
                {item.question}
              </button>
            ) : (
              <span>{item.question}</span>
            )}
          </li>
        ))}
      </ul>
      {children}
    </Sheet>
  );
}

// Inline disclosure, not a nested dialog: the explanation expands in place so the sheet keeps one focus trap.
export function MeaningExplainer({ children }: { children: React.ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="explainer">
      <button type="button" className="explainer-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
        {t("ux.meaning.toggle")}
      </button>
      {open && (
        <div id={id} className="explainer-body">
          {children}
        </div>
      )}
    </div>
  );
}
