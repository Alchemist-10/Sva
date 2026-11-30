// #70: focus return after a dialog, sheet or inline preview closes (lib/a11y/focusReturn.ts).
import { describe, expect, it } from "vitest";
import { type FocusDoc, type Focusable, focusLost, returnFocus } from "../lib/a11y/focusReturn";

type Fake = Focusable & { name: string; disabled?: boolean; isConnected: boolean };

function world() {
  const body = { name: "body" };
  const doc = {
    activeElement: body as unknown,
    body,
    els: new Map<string, Fake>(),
    getElementById(id: string) {
      return this.els.get(id) ?? null;
    },
  };
  const el = (name: string, init: Partial<Fake> = {}): Fake => {
    const e: Fake = {
      name,
      isConnected: true,
      ...init,
      focus() {
        if (e.isConnected && !e.disabled) doc.activeElement = e;
      },
    };
    return e;
  };
  const main = el("main");
  doc.els.set("main", main);
  return { doc: doc as FocusDoc & typeof doc, el, main, body };
}

describe("focusLost", () => {
  it("is true on body, null or a removed element, false on a connected element", () => {
    const w = world();
    expect(focusLost(w.doc)).toBe(true);
    w.doc.activeElement = null;
    expect(focusLost(w.doc)).toBe(true);
    const gone = w.el("input", { isConnected: false });
    w.doc.activeElement = gone;
    expect(focusLost(w.doc)).toBe(true);
    w.doc.activeElement = w.el("link");
    expect(focusLost(w.doc)).toBe(false);
  });
});

describe("returnFocus", () => {
  it("focuses the opener when the closed dialog took focus with it", () => {
    const w = world();
    const opener = w.el("Talk to Ayu");
    w.doc.activeElement = w.el("Ask", { isConnected: false });
    expect(returnFocus(w.doc, opener)).toBe(opener);
    expect(w.doc.activeElement).toBe(opener);
  });

  it("leaves focus alone when the user already moved it to a connected control", () => {
    const w = world();
    const elsewhere = w.el("Today link");
    w.doc.activeElement = elsewhere;
    expect(returnFocus(w.doc, w.el("Report"))).toBeNull();
    expect(w.doc.activeElement).toBe(elsewhere);
  });

  it("falls back to the main landmark when the opener is gone or cannot take focus", () => {
    const w = world();
    expect(returnFocus(w.doc, w.el("Report", { isConnected: false }))).toBe(w.main);
    expect(w.doc.activeElement).toBe(w.main);
    w.doc.activeElement = w.body;
    expect(returnFocus(w.doc, w.el("Delete", { disabled: true }))).toBe(w.main);
    w.doc.activeElement = w.body;
    expect(returnFocus(w.doc, null)).toBe(w.main);
  });

  it("does nothing without an opener or a main landmark", () => {
    const w = world();
    w.doc.els.clear();
    expect(returnFocus(w.doc, undefined)).toBeNull();
    expect(w.doc.activeElement).toBe(w.body);
  });
});
