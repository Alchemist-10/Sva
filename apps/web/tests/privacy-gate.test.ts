// #33 privacy gate. Enumerates the code so a new route, storage call or
// outbound host cannot slip past: every /api route answers no-store on success
// and failure, the service worker never handles /api, client code never uses
// localStorage/sessionStorage/cookies or console logging, and the built client
// references no third-party host it could fetch from.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { runInNewContext } from "node:vm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import config from "../next.config";

const WEB = new URL("..", import.meta.url).pathname;
const CASES = new URL("../../../contracts/fixtures/cases/", import.meta.url).pathname;
const fixture = (name: string) => JSON.parse(readFileSync(join(CASES, `${name}.json`), "utf-8")).data;
const ORIGIN = "http://localhost:3000";

function files(dir: string, ext: RegExp): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p, ext) : ext.test(n) ? [p] : [];
  });
}

const ROUTES = files(join(WEB, "app/api"), /^route\.ts$/).map((p) => relative(join(WEB, "app/api"), p).replace(/\/route\.ts$/, ""));

const wav = () => {
  const b = new Uint8Array(64);
  b.set([82, 73, 70, 70], 0);
  b.set([87, 65, 86, 69], 8);
  return new Response(b, { headers: { "content-type": "audio/wav" } });
};
const json = (body: unknown) => new Request(`${ORIGIN}/api/x`, { method: "POST", body: JSON.stringify(body), headers: { origin: ORIGIN, "content-type": "application/json" } });
const multipart = () => {
  const form = new FormData();
  form.set("metadata", JSON.stringify(fixture("transcribe-meta-valid")));
  form.set("audio", new Blob([new Uint8Array([1, 2, 3])], { type: "audio/wav" }), "clip.wav");
  return new Request(`${ORIGIN}/api/transcribe`, { method: "POST", body: form, headers: { origin: ORIGIN } });
};

// One valid request and one valid upstream reply per route. A route missing here fails the gate.
const VALID: Record<string, { method: "GET" | "POST"; request?: () => Request; bad?: () => Request; reply?: () => Response }> = {
  capabilities: { method: "GET", reply: () => Response.json(fixture("capabilities-keyless")) },
  health: { method: "GET", reply: () => Response.json(fixture("health-ready")) },
  livez: { method: "GET" },
  intent: { method: "POST", request: () => json(fixture("intent-request-valid")), bad: () => json({ history: [] }), reply: () => Response.json(fixture("intent-query-today")) },
  extract: { method: "POST", request: () => json(fixture("extract-request-valid")), bad: () => json({ history: [] }), reply: () => Response.json(fixture("extract-response-valid")) },
  "question-matches": {
    method: "POST",
    request: () => json(fixture("question-matches-valid")),
    bad: () => json(fixture("question-matches-invalid-index")),
    reply: () => Response.json({ matches: [0] }),
  },
  speak: { method: "POST", request: () => json(fixture("speak-valid")), bad: () => json({ text: "" }), reply: wav },
  transcribe: { method: "POST", request: multipart, bad: () => json({}), reply: () => Response.json(fixture("transcribe-response-valid")) },
};

describe("every /api route is no-store", () => {
  beforeEach(() => vi.stubEnv("API_INTERNAL_URL", "http://api:8000"));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("enumerates the route files and has a case for each", () => {
    expect(ROUTES.length).toBeGreaterThan(0);
    expect(ROUTES.filter((r) => !VALID[r])).toEqual([]);
  });

  it.each(ROUTES)("/api/%s answers no-store on success, upstream failure, bad upstream reply and bad request", async (route) => {
    const c = VALID[route];
    const mod = (await import(`../app/api/${route}/route.ts`)) as Record<string, (r: Request) => Promise<Response> | Response>;
    expect(Object.keys(mod).filter((k) => /^(GET|POST|PUT|PATCH|DELETE)$/.test(k))).toEqual([c.method]);
    const call = () => mod[c.method](c.request ? c.request() : new Request(`${ORIGIN}/api/${route}`));
    const seen: number[] = [];
    const upstreams = [
      async () => c.reply?.() ?? new Response(null, { status: 204 }),
      async () => {
        throw new TypeError("connect ECONNREFUSED");
      },
      async () => new Response("<html>upstream proxy page</html>", { status: 200, headers: { "content-type": "text/html" } }),
    ];
    for (const up of upstreams) {
      vi.stubGlobal("fetch", vi.fn(up));
      const r = await call();
      seen.push(r.status);
      expect(r.headers.get("cache-control"), `${route} ${r.status}`).toBe("no-store");
    }
    if (c.bad) {
      const r = await mod[c.method](c.bad());
      expect(r.status).toBeGreaterThanOrEqual(400);
      expect(r.headers.get("cache-control")).toBe("no-store");
    }
    if (c.reply) expect(seen[0]).toBe(200);
  });

  it("next.config sets no-store on /api/* and the baseline security headers", async () => {
    const rules = await config.headers!();
    const api = rules.find((r) => r.source === "/api/:path*");
    expect(api?.headers).toContainEqual({ key: "Cache-Control", value: "no-store" });
    const all = rules.find((r) => r.source === "/:path*")?.headers.map((h) => h.key) ?? [];
    expect(all).toEqual(expect.arrayContaining(["X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy"]));
  });

  it("next.config sets a Content-Security-Policy on every route with no third-party host", async () => {
    const rules = await config.headers!();
    const csp = rules.find((r) => r.source === "/:path*")?.headers.find((h) => h.key === "Content-Security-Policy")?.value ?? "";
    const dir = new Map(csp.split(";").map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v] as const));
    expect(dir.get("default-src")).toEqual(["'self'"]);
    expect(dir.get("script-src")).toEqual(["'self'", "'unsafe-inline'"]);
    expect(dir.get("connect-src")).toEqual(["'self'"]);
    expect(dir.get("media-src")).toEqual(["'self'", "blob:"]);
    expect(dir.get("img-src")).toEqual(["'self'", "data:", "blob:"]);
    expect(dir.get("font-src")).toEqual(["'self'"]);
    expect(dir.get("worker-src")).toEqual(["'self'"]);
    expect(dir.get("object-src")).toEqual(["'none'"]);
    expect(dir.get("base-uri")).toEqual(["'self'"]);
    expect(dir.get("frame-ancestors")).toEqual(["'none'"]);
    expect(dir.get("form-action")).toEqual(["'self'"]);
    for (const v of dir.values()) for (const s of v) expect(s, csp).toMatch(/^('self'|'none'|'unsafe-inline'|data:|blob:)$/);
    // No 'unsafe-eval': zod must skip its `new Function` probe in the browser or every parse reports a violation.
    expect(readFileSync(join(WEB, "lib/zodConfig.ts"), "utf-8")).toMatch(/z\.config\(\{ jitless: true \}\)/);
    for (const f of ["components/ProfileProvider.tsx", "components/shell/AppShell.tsx"])
      expect(readFileSync(join(WEB, f), "utf-8").split("\n").find((l) => l.startsWith("import ")), f).toBe('import "@/lib/zodConfig";');
  });
});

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

  it("passes every /api route through untouched for GET, POST, query strings and navigations", () => {
    const w = worker();
    for (const route of ROUTES) {
      for (const path of [`/api/${route}`, `/api/${route}?x=1`, `/api/${route}/`]) {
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

  it("fetches only same-origin paths from the browser and builds the API URL on the server only", () => {
    expect(scan(/fetch\(\s*["'`]https?:/)).toEqual([]);
    expect(scan(/NEXT_PUBLIC_/)).toEqual([]);
    // Only the server-side proxies read API_INTERNAL_URL (through apiBase).
    expect(scan(/apiBase\(\)\s*\+/)).toEqual(["lib/proxy.ts:63", "lib/voice/speakProxy.ts:53"]);
    expect(scan(/sendBeacon|new WebSocket|new EventSource/)).toEqual([]);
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
const STATIC = join(WEB, ".next/static");

describe.skipIf(!existsSync(STATIC))("built client (after npm run build)", () => {
  // skipIf still runs this body to collect tests, so guard the scan for runs before a build (CI tests before it builds).
  const built = existsSync(STATIC) ? [...files(STATIC, /\.(js|css)$/), ...files(join(WEB, ".next/server/app"), /\.html$/)] : [];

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
