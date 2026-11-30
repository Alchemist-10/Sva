"use client";

import { type RefObject, useEffect, useRef } from "react";

export type Focusable = { focus(options?: FocusOptions): void; readonly isConnected: boolean };
export type FocusDoc = { readonly activeElement: unknown; readonly body: unknown; getElementById(id: string): Focusable | null };

// Focus is lost when the closed dialog took the focused element with it, or nothing has focus.
export function focusLost(doc: FocusDoc): boolean {
  const a = doc.activeElement as Focusable | null;
  return !a || a === doc.body || !a.isConnected;
}

// After a dialog, sheet or inline preview closes, move focus back to the control that opened it.
// If that control is gone (the row changed after a save) or cannot take focus (disabled while
// busy), focus the main landmark instead.
// Focus the user already moved somewhere else is left alone.
export function returnFocus(doc: FocusDoc, opener: Focusable | null | undefined): Focusable | null {
  if (!focusLost(doc)) return null;
  if (opener?.isConnected) {
    opener.focus();
    if (doc.activeElement === opener) return opener;
  }
  const main = doc.getElementById("main");
  main?.focus({ preventScroll: true });
  return main;
}

// Read at close time on purpose: an inline preview's start button is a new node by then.
const latest = (r: RefObject<HTMLElement | null> | undefined) => r?.current ?? null;

// Remembers the focused control when `open` turns true and returns focus to it (or to `opener`,
// for inline previews whose start button is replaced while open) when `open` turns false or the
// component unmounts. The first capture is kept so a Strict Mode effect replay cannot record a
// control inside the dialog.
export function useReturnFocus(open: boolean, opener?: RefObject<HTMLElement | null>) {
  const saved = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!open) {
      saved.current = null;
      return;
    }
    const a = document.activeElement;
    if (!saved.current && a instanceof HTMLElement && a !== document.body) saved.current = a;
    return () => {
      returnFocus(document, latest(opener) ?? saved.current);
    };
  }, [open, opener]);
}
