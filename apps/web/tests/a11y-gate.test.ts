// #33 accessibility gate, static part: parses every app/component TSX file with
// the TypeScript compiler and checks labels, button names, captions next to
// every audio path and lang on Malayalam/Hindi text. Keyboard flow, focus,
// 360 px, 200% zoom and real script rendering need a browser (docs/release-gate.md).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const WEB = new URL("..", import.meta.url).pathname;
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : n.endsWith(".tsx") ? [p] : [];
  });
}
const SOURCES = [...files(join(WEB, "app")), ...files(join(WEB, "components"))].map((p) => {
  const text = readFileSync(p, "utf-8");
  return { file: relative(WEB, p), text, sf: ts.createSourceFile(p, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX) };
});

type El = ts.JsxElement | ts.JsxSelfClosingElement;
const opening = (e: El) => (ts.isJsxElement(e) ? e.openingElement : e);
const tag = (e: El) => opening(e).tagName.getText();
const attr = (e: El, name: string) => opening(e).attributes.properties.find((p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText() === name);
const attrText = (a: ts.JsxAttribute | undefined) => (a?.initializer ? (ts.isStringLiteral(a.initializer) ? a.initializer.text : (a.initializer as ts.JsxExpression).expression?.getText() ?? "") : "");
const spreads = (e: El) => opening(e).attributes.properties.some(ts.isJsxSpreadAttribute);

function elements(sf: ts.SourceFile): El[] {
  const out: El[] = [];
  const walk = (n: ts.Node) => {
    if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n)) out.push(n);
    n.forEachChild(walk);
  };
  walk(sf);
  return out;
}
const parentElement = (n: ts.Node): ts.JsxElement | null => {
  for (let p = n.parent; p; p = p.parent) if (ts.isJsxElement(p) && p.openingElement !== n && p.closingElement !== n) return p;
  return null;
};
const where = (file: string, sf: ts.SourceFile, n: ts.Node) => `${file}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;

describe("accessible names (static)", () => {
  it("parses the app and component files", () => {
    expect(SOURCES.length).toBeGreaterThan(20);
  });

  it("every input, select and textarea has a label, aria-label or aria-labelledby", () => {
    const missing: string[] = [];
    for (const { file, sf } of SOURCES) {
      const els = elements(sf);
      const fors = new Set(els.filter((e) => tag(e) === "label").map((e) => attrText(attr(e, "htmlFor"))));
      for (const e of els) {
        if (!["input", "select", "textarea"].includes(tag(e))) continue;
        if (attrText(attr(e, "type")) === "hidden") continue;
        const named = attr(e, "aria-label") || attr(e, "aria-labelledby") || spreads(e);
        const id = attrText(attr(e, "id"));
        let wrapped = false;
        for (let p = parentElement(e); p; p = parentElement(p)) if (tag(p) === "label") wrapped = true;
        if (!named && !wrapped && !(id && fors.has(id))) missing.push(where(file, sf, e));
      }
    }
    expect(missing).toEqual([]);
  });

  it("every button has visible text or an aria-label", () => {
    const missing: string[] = [];
    for (const { file, sf } of SOURCES)
      for (const e of elements(sf)) {
        if (tag(e) !== "button" || attr(e, "aria-label") || attr(e, "aria-labelledby")) continue;
        const text = ts.isJsxElement(e) && e.children.some((c) => (ts.isJsxText(c) ? c.text.trim() !== "" : true));
        if (!text) missing.push(where(file, sf, e));
      }
    expect(missing).toEqual([]);
  });
});

describe("captions for spoken output (static)", () => {
  // Any component that can play audio must also render the spoken text as a caption.
  const AUDIO = /new Audio\(|new SpeechPlayer\(|new ReadAloud\(|<audio\b/;
  const players = SOURCES.filter((s) => AUDIO.test(s.text));

  it("finds the audio paths", () => {
    expect(players.map((s) => s.file).sort()).toEqual([
      "components/AyuWelcome.tsx",
      "components/EmergencyCard.tsx",
      "components/ayu/AskAyu.tsx",
      "components/consultation/VisitQuestions.tsx",
      "components/receipt/ReadAloud.tsx",
    ]);
  });

  it.each(players.map((p) => [p.file, p] as const))("%s renders a caption element", (_f, s) => {
    const captions = elements(s.sf).filter((e) => /caption/.test(attrText(attr(e, "className"))));
    expect(captions.length).toBeGreaterThan(0);
    expect(s.text).not.toMatch(/autoPlay|autoplay/);
  });
});

describe("lang on Malayalam and Hindi text (static)", () => {
  const INDIC = /[ऀ-ॿഀ-ൿ]/;
  // Sources whose values are Malayalam or Hindi script, or user/transcript text in the transcript locale.
  const INDIC_SOURCES = /\bLOCALE_NAMES\b|\bLANGUAGES\b/;

  it("literal script text, locale names and quoted transcript text sit inside an element with lang", () => {
    const missing: string[] = [];
    for (const { file, sf } of SOURCES) {
      const hasLang = (e: El | null) => {
        for (let p: El | null = e; p; p = parentElement(p)) if (attr(p, "lang")) return true;
        return false;
      };
      const visit = (n: ts.Node) => {
        if (ts.isJsxText(n) && INDIC.test(n.text) && !hasLang(parentElement(n))) missing.push(where(file, sf, n));
        const x = n.kind === ts.SyntaxKind.JsxExpression ? (n as ts.JsxExpression).expression : undefined;
        const lookup = x && ts.isElementAccessExpression(x) && INDIC_SOURCES.test(x.expression.getText());
        const mapped = x && ts.isCallExpression(x) && /\.map$/.test(x.expression.getText()) && INDIC_SOURCES.test(x.expression.getText());
        if (x && (lookup || mapped)) {
          // A map over the locale list must give each item a lang; a direct lookup needs an enclosing lang.
          if (mapped && ts.isCallExpression(x)) {
            const fn = x.arguments[0];
            const body = fn && ts.isArrowFunction(fn) ? fn.body : undefined;
            const el = body && ts.isParenthesizedExpression(body) ? body.expression : body;
            if (!el || !(ts.isJsxElement(el) || ts.isJsxSelfClosingElement(el)) || !attr(el, "lang")) missing.push(where(file, sf, n));
          } else if (!hasLang(parentElement(n))) missing.push(where(file, sf, n));
        }
        n.forEachChild(visit);
      };
      visit(sf);
      for (const e of elements(sf)) {
        const cls = attrText(attr(e, "className")).split(/\s+/);
        // Transcript text and quotes from it. Free text the user typed elsewhere (symptoms, Ask Ayu) has no known language (gap in docs).
        const quoted = ["q", "blockquote"].includes(tag(e)) || cls.includes("evidence") || (cls.includes("segment-text") && file.startsWith("components/consultation/"));
        if (quoted && !hasLang(e)) missing.push(where(file, sf, e));
        if (tag(e) === "textarea" && file.startsWith("components/consultation/") && !attr(e, "lang")) missing.push(where(file, sf, e));
      }
    }
    expect(missing).toEqual([]);
  });

  it("the document declares a language", () => {
    expect(readFileSync(join(WEB, "app/layout.tsx"), "utf-8")).toMatch(/<html lang="en-IN"/);
  });
});

describe("skip link and focus return (static, #70)", () => {
  const FOCUSABLE = new Set(["a", "button", "input", "select", "textarea", "Link", "Wordmark", "ProfileButton"]);
  const shell = SOURCES.find((s) => s.file === "components/shell/AppShell.tsx")!;

  it("the first focusable element of the shell is a skip link to the main landmark", () => {
    const fn = shell.sf.statements.find((n): n is ts.FunctionDeclaration => ts.isFunctionDeclaration(n) && n.name?.text === "AppShell")!;
    const ret = fn.body!.statements.find(ts.isReturnStatement)!;
    const first = elements(ret as unknown as ts.SourceFile).find((e) => FOCUSABLE.has(tag(e)))!;
    expect(tag(first)).toBe("a");
    expect(attrText(attr(first, "href"))).toBe("#main");
    expect(attrText(attr(first, "className"))).toBe("skip-link");
    const main = elements(shell.sf).find((e) => tag(e) === "main")!;
    expect(attrText(attr(main, "id"))).toBe("main");
    expect(attrText(attr(main, "tabIndex"))).toBe("-1");
    // Off screen until focused, then visible.
    const css = readFileSync(join(WEB, "app/globals.css"), "utf-8");
    expect(css).toMatch(/\.skip-link \{[^}]*transform: translateY\(-200%\)/);
    expect(css).toMatch(/\.skip-link:focus \{\s*transform: none;/);
  });

  it("every dialog, sheet and inline preview returns focus to its opener", () => {
    const dialogs = SOURCES.filter((s) => /role="dialog"|aria-modal/.test(s.text)).map((s) => s.file);
    expect(dialogs.sort()).toEqual(["components/consultation/RecordConsultation.tsx", "components/shell/AppShell.tsx", "components/ui/Sheet.tsx"]);
    for (const f of [...dialogs, "components/DeleteData.tsx", "components/ExportProfile.tsx"]) expect(SOURCES.find((s) => s.file === f)!.text, f).toMatch(/useReturnFocus\(/);
    // Every other sheet is the shared Sheet, which restores focus itself.
    const sheets = SOURCES.filter((s) => /<Sheet\b/.test(s.text));
    expect(sheets.map((s) => s.file).sort()).toEqual(["components/RecordMeasurement.tsx", "components/RecordSymptom.tsx", "components/TodayDoses.tsx", "components/circle/InviteSheet.tsx", "components/ui/HelpSheet.tsx"]);
    for (const s of sheets) expect(s.text, s.file).toMatch(/import \{[^}]*\bSheet\b[^}]*\} from "(?:\.\/ui\/Sheet|\.\/Sheet|\.\.\/ui\/Sheet)"/);
  });
});
