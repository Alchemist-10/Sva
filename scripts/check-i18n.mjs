import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WEB = join(ROOT, "apps/web");
const ts = createRequire(join(WEB, "package.json"))("typescript");

// Directories whose TSX must render every user-visible string through t(). Feature i18n tickets append here.
const MIGRATED_DIRS = ["apps/web/components/shell", "apps/web/components/settings", "apps/web/components/account", "apps/web/app/account", "apps/web/components/consultation", "apps/web/app/consultation", "apps/web/components/receipt", "apps/web/components/readings", "apps/web/app/readings", "apps/web/components/ui", "apps/web/components/today", "apps/web/app/medicines", "apps/web/app/appointments", "apps/web/components/circle", "apps/web/app/circle", "apps/web/app/join", "apps/web/app/person"];
const ATTRS = new Set(["aria-label", "placeholder", "title", "alt"]);
// Brand names stay untranslated.
const ALLOWED = new Set(["sva", "Sva", "Ayu"]);
const LOCALES = ["ml", "hi"];

const errors = [];
const fail = (m) => errors.push(m);

const placeholders = (v) => {
  const s = typeof v === "string" ? v : [v.text, v.one, v.other].filter((x) => typeof x === "string").join(" ");
  return [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort().join(",");
};

async function loadCatalogs() {
  const dir = join(WEB, "lib/i18n/messages");
  const tmp = mkdtempSync(join(tmpdir(), "sva-i18n-"));
  try {
    const out = [];
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".ts") && f !== "index.ts")) {
      const src = readFileSync(join(dir, f), "utf-8");
      const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
      if (/^\s*import\s/m.test(js)) fail(`${f}: catalogs may only import types`);
      const p = join(tmp, f.replace(/\.ts$/, ".mjs"));
      writeFileSync(p, js);
      const mod = await import(pathToFileURL(p).href);
      const cats = Object.values(mod).filter((v) => v && typeof v === "object" && "en" in v && "ml" in v && "hi" in v);
      if (cats.length !== 1) fail(`${f}: expected exactly one exported { en, ml, hi } catalog`);
      for (const c of cats) out.push([f, c]);
    }
    return out;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function checkCatalog(f, c) {
  const keys = Object.keys(c.en).sort();
  for (const l of LOCALES) {
    const lk = Object.keys(c[l]).sort();
    for (const k of keys.filter((k) => !lk.includes(k))) fail(`${f}: ${l} is missing key ${k}`);
    for (const k of lk.filter((k) => !keys.includes(k))) fail(`${f}: ${l} has extra key ${k}`);
    for (const k of lk) {
      const v = c[l][k];
      if (!v || typeof v !== "object" || typeof v.reviewed !== "boolean") fail(`${f}: ${l}.${k} needs a boolean "reviewed"`);
      else if (k in c.en && [v.text, v.one, v.other].some((x) => typeof x === "string" && x.trim()) && placeholders(v) !== placeholders(c.en[k])) {
        fail(`${f}: ${l}.${k} placeholders {${placeholders(v)}} differ from en {${placeholders(c.en[k])}}`);
      }
    }
  }
}

const prose = (s) => s.split(/[^\p{L}]+/u).some((w) => /\p{L}{2,}/u.test(w) && !ALLOWED.has(w));

function tsxFiles(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? tsxFiles(p) : n.endsWith(".tsx") ? [p] : [];
  });
}

function checkTsx(file) {
  const sf = ts.createSourceFile(file, readFileSync(file, "utf-8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const at = (n) => `${relative(ROOT, file)}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
  const literal = (n) => (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) ? n.text : ts.isTemplateExpression(n) ? n.getText() : null);
  const visit = (n) => {
    if (ts.isJsxText(n) && prose(n.text)) fail(`${at(n)}: JSX text "${n.text.trim()}" must use t()`);
    if (ts.isJsxAttribute(n) && ATTRS.has(n.name.getText()) && n.initializer) {
      const init = n.initializer;
      const v = ts.isStringLiteral(init) ? init.text : ts.isJsxExpression(init) && init.expression ? literal(init.expression) : null;
      if (v !== null && prose(v)) fail(`${at(n)}: ${n.name.getText()}="${v}" must use t()`);
    }
    if (ts.isJsxExpression(n) && n.parent && (ts.isJsxElement(n.parent) || ts.isJsxFragment(n.parent)) && n.expression) {
      const v = literal(n.expression);
      if (v !== null && prose(v)) fail(`${at(n)}: JSX string "${v}" must use t()`);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
}

for (const [f, c] of await loadCatalogs()) checkCatalog(f, c);
for (const d of MIGRATED_DIRS) for (const f of tsxFiles(join(ROOT, d))) checkTsx(f);

if (errors.length) {
  console.error(`check-i18n: ${errors.length} problem(s)\n` + errors.map((e) => `  ${e}`).join("\n"));
  process.exit(1);
}
console.log("check-i18n: catalogs and migrated directories are clean");
