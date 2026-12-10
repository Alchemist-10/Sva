// #33 privacy gate, updated for the static export (#104). Headers, CSP and /api
// routing belong to the edge (Caddy, #105), so this file checks what the client
// code can do: the service worker never handles /api, client code never uses
// localStorage/sessionStorage/cookies or console logging, browser API calls go
// through apiUrl(), and the built client references no third-party host it could fetch from.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { API_PATHS } from "../lib/platform/api";

const WEB = new URL("..", import.meta.url).pathname;
const ORIGIN = "http://localhost:3000";

function files(dir: string, ext: RegExp): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p, ext) : ext.test(n) ? [p] : [];
  });
}

describe("service worker never handles /api", () => {
  function worker() {
    const handlers = new Map<string, (e: unknown) => void>();
    const caches = { keys: vi.fn(async () => []), open: vi.fn(), delete: vi.fn(), match: vi.fn() };
    const fetch = vi.fn();
    const scope = { location: new URL(`${ORIGIN}/`), clients: { claim: vi.fn() }, skipWaiting: vi.fn(), addEventListener: (t: string, h: (e: unknown) => void) => handlers.set(t, h) };
    runInNewContext(readFileSync(join(WEB, "public/sw.js"), "utf-8"), { self: scope, URL, Request, Response, TextEncoder, crypto, caches, fetch });
    const dispatch = (request: Request, navigate = false) => {
      if (navigate) Object.defineProperty(request, "mode", { value: "navigate" });
      const respondWith = vi.fn();
      handlers.get("fetch")!({ request, respondWith, waitUntil: vi.fn() });
      return respondWith;
    };
    return { dispatch, caches, fetch };
  }

  it("passes every speech API path through untouched for GET, POST, query strings and navigations", () => {
    const w = worker();
    for (const api of API_PATHS) {
      for (const path of [api, `${api}?x=1`, `${api}/`]) {
        expect(w.dispatch(new Request(`${ORIGIN}${path}`)), path).not.toHaveBeenCalled();
        expect(w.dispatch(new Request(`${ORIGIN}${path}`, { method: "POST", body: "{}" })), path).not.toHaveBeenCalled();
        expect(w.dispatch(new Request(`${ORIGIN}${path}`), true), path).not.toHaveBeenCalled();
      }
    }
    for (const path of ["/audio/ayu/welcome-en-IN.wav", "/consultation", "/summary", "/appointments"])
      expect(w.dispatch(new Request(`${ORIGIN}${path}`)), path).not.toHaveBeenCalled();
    expect(w.caches.open).not.toHaveBeenCalled();
    expect(w.fetch).not.toHaveBeenCalled();
    // The harness does see the static assets the worker is meant to serve.
    expect(w.dispatch(new Request(`${ORIGIN}/_next/static/chunks/main.js`))).toHaveBeenCalledOnce();
  });
});

const SOURCES = ["app", "components", "lib"].flatMap((d) => files(join(WEB, d), /\.(ts|tsx|js|mjs)$/)).map((p) => relative(WEB, p));
const scan = (re: RegExp) =>
  SOURCES.flatMap((f) =>
    readFileSync(join(WEB, f), "utf-8")
      .split("\n")
      .flatMap((line, i) => (re.test(line) && !/^\s*(\/\/|\*)/.test(line) ? [`${f}:${i + 1}`] : [])),
  );

describe("client storage and logging", () => {
  it("never touches localStorage, sessionStorage or document.cookie (allowlist: none)", () => {
    expect(SOURCES.length).toBeGreaterThan(50);
    expect(scan(/\b(localStorage|sessionStorage)\b|document\.cookie|cookieStore/)).toEqual([]);
  });

  it("never logs to the console and never writes Cache Storage outside the service worker", () => {
    expect(scan(/\bconsole\.(log|info|debug|warn|error|trace|dir|table)\b/)).toEqual([]);
    expect(scan(/\bcaches\.(open|put|match|keys|delete)\b/)).toEqual([]);
  });

  it("fetches only same-origin paths from the browser", () => {
    expect(scan(/fetch\(\s*["'`]https?:/)).toEqual([]);
    expect(scan(/sendBeacon|new WebSocket|new EventSource/)).toEqual([]);
  });

  it("reads the build-time API origin only in lib/platform/api.ts, and only as NEXT_PUBLIC_SVA_API_ORIGIN", () => {
    expect(scan(/NEXT_PUBLIC_/).filter((hit) => !hit.startsWith("lib/platform/api.ts:"))).toEqual([]);
    expect(scan(/NEXT_PUBLIC_(?!SVA_API_ORIGIN\b)/)).toEqual([]);
  });
});

describe("browser code runs zod without eval", () => {
  it("keeps zod jitless so no 'unsafe-eval' is needed", () => {
    // Zod must skip its `new Function` probe in the browser or every parse reports a violation.
    expect(readFileSync(join(WEB, "lib/zodConfig.ts"), "utf-8")).toMatch(/z\.config\(\{ jitless: true \}\)/);
    for (const f of ["components/ProfileProvider.tsx", "components/shell/AppShell.tsx"])
      expect(readFileSync(join(WEB, f), "utf-8").split("\n").find((l) => l.startsWith("import ")), f).toBe('import "@/lib/zodConfig";');
  });
});

// Hosts that appear in the built client only as string constants, never as a request target.
const HOST_ALLOWLIST: Record<string, string> = {
  "www.w3.org": "XML namespace URIs (SVG, XHTML, MathML) in React DOM",
  "nextjs.org": "documentation links inside Next.js error messages",
  "react.dev": "documentation links inside React error messages",
  "github.com": "core-js polyfill license string",
  "json-schema.org": "zod JSON Schema $schema identifiers",
  a: "core-js URL feature-detection with a dummy base",
  x: "URL parsing with a dummy base",
  n: "Next.js server-side dummy base for new URL()",
};
const OUT = join(WEB, "out");
const STATIC = join(OUT, "_next/static");

// Skipped with a visible title until `npm run build` has produced apps/web/out.
describe.skipIf(!existsSync(OUT))("built client (static export in apps/web/out; skipped when out/ is missing)", () => {
  // skipIf still runs this body to collect tests, so guard the scan for runs before a build (CI tests before it builds).
  const built = existsSync(OUT) ? [...files(STATIC, /\.(js|css)$/), ...files(OUT, /\.html$/)] : [];

  it("contains no request to a third-party host", () => {
    expect(built.length).toBeGreaterThan(0);
    const hosts = new Map<string, string>();
    for (const f of built) for (const m of readFileSync(f, "utf-8").matchAll(/https?:\/\/([A-Za-z0-9.-]+)/g)) hosts.set(m[1], relative(WEB, f));
    expect([...hosts.keys()].filter((h) => !(h in HOST_ALLOWLIST))).toEqual([]);
    for (const f of built) {
      const text = readFileSync(f, "utf-8");
      expect(text, f).not.toMatch(/(src|href)=["']?(https?:)?\/\/[^"'\s>]/);
      expect(text, f).not.toMatch(/url\(\s*["']?(https?:)?\/\//);
      expect(text, f).not.toMatch(/@import\s+(url\()?["']?(https?:)?\/\//);
      expect(text, f).not.toMatch(/fetch\(\s*["'`]https?:/);
    }
  });
});
