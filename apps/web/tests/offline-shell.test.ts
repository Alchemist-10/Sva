import { existsSync, readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

const ORIGIN = "https://sva.test";
const HOME = `${ORIGIN}/`;
const CACHE_PREFIX = "sva-public-shell-";
const SCRIPT = "/_next/static/chunks/main.js";
const STYLE = "/_next/static/css/main.css";
const FONT = "/_next/static/media/main.woff2";
const FIRST = `<title>First shell</title><script src="${SCRIPT}"></script><link href="${STYLE}"><link href="${FONT}">`;
const FONTS = ["/fonts/NotoSansMalayalam-v2.104.woff2", "/fonts/NotoSansDevanagari-v2.007.woff2"];
const SECOND_SCRIPT = "/_next/static/chunks/next.js";
const SECOND = `<title>Second shell</title><script src="${SECOND_SCRIPT}"></script>`;
const WORKER = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");

interface WorkerEvent {
  request?: Request;
  respondWith: (result: Promise<Response>) => void;
  waitUntil: (settled: Promise<unknown>) => void;
}

function appRequest(path: string, init?: RequestInit, navigation = false): Request {
  const request = new Request(new URL(path, HOME), init);
  // Node's Request constructor does not accept the browser-only navigate mode.
  if (navigation) Object.defineProperty(request, "mode", { value: "navigate" });
  return request;
}

function workerHarness() {
  const handlers = new Map<string, (event: WorkerEvent) => void>();
  const storage = new Map<string, Map<string, Response>>();
  const network = new Map<string, Response>();
  const fetch = vi.fn(async (request: Request) => {
    const response = network.get(request.url);
    if (!response) throw new TypeError("Network unavailable");
    return response.clone();
  });
  const caches = {
    keys: async () => [...storage.keys()],
    delete: async (name: string) => storage.delete(name),
    open: async (name: string) => {
      const cache = storage.get(name) ?? new Map<string, Response>();
      storage.set(name, cache);
      return {
        match: async (key: string) => cache.get(key)?.clone(),
        put: async (key: string, response: Response) => cache.set(key, response.clone()),
        addAll: async (requests: Request[]) => {
          const responses = await Promise.all(requests.map(fetch));
          if (responses.some((response) => !response.ok)) throw new TypeError("Asset unavailable");
          for (const [index, request] of requests.entries()) cache.set(request.url, responses[index]);
        },
      };
    },
  };
  const scope = {
    location: new URL(HOME),
    registration: { scope: HOME },
    skipWaiting: vi.fn(async () => undefined),
    clients: { claim: vi.fn(async () => undefined) },
    addEventListener: (type: string, handler: (event: WorkerEvent) => void) => handlers.set(type, handler),
  };
  runInNewContext(WORKER, { self: scope, URL, Request, Response, TextEncoder, crypto, caches, fetch });

  function serve(path: string, body: string, headers: HeadersInit = {}) {
    network.set(new URL(path, HOME).href, new Response(body, { headers }));
  }

  async function dispatch(type: string, request?: Request): Promise<Response | undefined> {
    const jobs: Promise<unknown>[] = [];
    let result: Promise<Response> | undefined;
    const handler = handlers.get(type);
    if (!handler) throw new Error(`Missing worker listener for ${type}`);
    handler({
      request,
      respondWith: (response) => { result = response; },
      waitUntil: (job) => { jobs.push(job); },
    });
    const [response] = await Promise.all([result, Promise.all(jobs)]);
    return response;
  }

  function cacheName() {
    const names = [...storage.keys()].filter((name) => name.startsWith(CACHE_PREFIX));
    expect(names).toHaveLength(1);
    return names[0];
  }

  function serveFirstShell(body = FIRST) {
    serve("/", body, { "content-type": "text/html; charset=utf-8" });
    serve(SCRIPT, "public JavaScript");
    serve(STYLE, "public stylesheet");
    serve(FONT, "public font");
    for (const f of FONTS) serve(f, `bundled ${f}`);
  }

  return { serve, serveFirstShell, dispatch, cacheName, network, storage, fetch, scope };
}

describe("public app-shell worker", () => {
  it("warms only linked allowlisted assets with credential-free requests and saves the document last", async () => {
    const worker = workerHarness();
    worker.serveFirstShell(`${FIRST}<a href="/api/profile">profile</a><script src="${SCRIPT}?query=1"></script>`);
    await worker.dispatch("install");

    expect(worker.cacheName()).toMatch(/^sva-public-shell-v\d+-[a-f0-9]{64}$/);
    expect([...(worker.storage.get(worker.cacheName())?.keys() ?? [])]).toEqual([
      `${ORIGIN}${SCRIPT}`, `${ORIGIN}${STYLE}`, `${ORIGIN}${FONT}`, ...FONTS.map((f) => `${ORIGIN}${f}`), HOME,
    ]);
    expect(worker.fetch.mock.calls.map(([request]) => request.url)).toEqual([
      HOME, `${ORIGIN}${SCRIPT}`, `${ORIGIN}${STYLE}`, `${ORIGIN}${FONT}`, ...FONTS.map((f) => `${ORIGIN}${f}`),
    ]);
    for (const [request] of worker.fetch.mock.calls) {
      expect(request).toBeInstanceOf(Request);
      expect(request.credentials).toBe("omit");
      expect(request.headers.has("cookie")).toBe(false);
      expect(request.headers.has("authorization")).toBe(false);
    }
    expect(worker.scope.skipWaiting).toHaveBeenCalledOnce();
  });

  it("serves the warmed home and static dependencies when the network is unavailable", async () => {
    const worker = workerHarness();
    worker.serveFirstShell();
    await worker.dispatch("install");
    await worker.dispatch("activate");
    worker.network.clear();

    const home = await worker.dispatch("fetch", appRequest("/", {}, true));
    expect(await home?.text()).toBe(FIRST);
    for (const [path, body] of [[SCRIPT, "public JavaScript"], [STYLE, "public stylesheet"], [FONT, "public font"], ...FONTS.map((f) => [f, `bundled ${f}`])]) {
      const asset = await worker.dispatch("fetch", appRequest(path));
      expect(await asset?.text()).toBe(body);
    }
    expect(worker.scope.clients.claim).toHaveBeenCalledOnce();
  });

  it("keeps the bundled fonts that globals.css declares (#70)", () => {
    const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
    const declared = [...css.matchAll(/url\("(\/fonts\/[^"]+\.woff2)"\)/g)].map((m) => m[1]);
    expect(declared.sort()).toEqual([...FONTS].sort());
    for (const f of FONTS) {
      expect(WORKER).toContain(`"${f}"`);
      expect(existsSync(new URL(`../public${f}`, import.meta.url))).toBe(true);
    }
  });

  it.each([
    ["/api/health", {}, false],
    ["/fonts/NotoSansMalayalam-v2.104.woff2?x=1", {}, false],
    ["/api/transcribe", { method: "POST" }, false],
    ["/api/capabilities", {}, false],
    ["/api/intent", { method: "POST" }, false],
    ["/api/speak", { method: "POST" }, false],
    ["/api/extract", { method: "POST" }, false],
    ["/audio/consultation.wav", {}, false],
    ["/consultation/transcript", {}, true],
    ["/profiles/patient", {}, true],
    ["/?profile=patient", {}, true],
    ["/", {}, false],
    ["/", { headers: { authorization: "Bearer test-only" } }, true],
    [SCRIPT, { headers: { range: "bytes=0-1" } }, false],
    [SCRIPT, { method: "POST" }, false],
    [`${SCRIPT}?query=1`, {}, false],
    [`${SCRIPT}.map`, {}, false],
    [`https://elsewhere.test${SCRIPT}`, {}, false],
  ] satisfies [string, RequestInit, boolean][])("bypasses %s when outside the public policy", async (path, init, navigation) => {
    const worker = workerHarness();
    const response = await worker.dispatch("fetch", appRequest(path, init, navigation));
    expect(response).toBeUndefined();
    expect(worker.fetch).not.toHaveBeenCalled();
    expect(worker.storage.size).toBe(0);
  });

  it.each([["cache-control", "private"], ["cache-control", "no-store"], ["vary", "Cookie"]])(
    "does not publish a shell marked as private (%s: %s)", async (name, value) => {
      const worker = workerHarness();
      worker.serve("/", FIRST, { "content-type": "text/html", [name]: value });
      await expect(worker.dispatch("install")).rejects.toThrow();
      expect(worker.storage.size).toBe(0);
      expect(worker.scope.skipWaiting).not.toHaveBeenCalled();
    },
  );

  it("removes obsolete worker caches on activate and preserves other cache owners", async () => {
    const worker = workerHarness();
    worker.storage.set(`${CACHE_PREFIX}legacy`, new Map());
    worker.storage.set("unrelated-cache", new Map());
    worker.serveFirstShell();
    await worker.dispatch("install");
    await worker.dispatch("activate");

    expect([...worker.storage.keys()]).toEqual(["unrelated-cache", worker.cacheName()]);
  });

  it("publishes a changed document after its new assets warm and supersedes the previous shell", async () => {
    const worker = workerHarness();
    worker.serveFirstShell();
    await worker.dispatch("install");
    const previousName = worker.cacheName();
    worker.storage.set("unrelated-cache", new Map());
    worker.serve("/", SECOND, { "content-type": "text/html" });
    worker.serve(SECOND_SCRIPT, "new public JavaScript");

    const online = await worker.dispatch("fetch", appRequest("/", {}, true));
    expect(await online?.text()).toBe(SECOND);
    const currentName = worker.cacheName();
    expect(currentName).not.toBe(previousName);
    expect([...worker.storage.keys()]).toEqual(["unrelated-cache", currentName]);
    worker.network.clear();
    const offline = await worker.dispatch("fetch", appRequest("/", {}, true));
    expect(await offline?.text()).toBe(SECOND);
  });

  it("preserves the previous complete shell when an asset for a refresh cannot be fetched", async () => {
    const worker = workerHarness();
    worker.serveFirstShell();
    await worker.dispatch("install");
    const previousName = worker.cacheName();
    worker.serve("/", SECOND, { "content-type": "text/html" });

    const online = await worker.dispatch("fetch", appRequest("/", {}, true));
    expect(await online?.text()).toBe(SECOND);
    expect(worker.cacheName()).toBe(previousName);
    worker.network.clear();
    const offline = await worker.dispatch("fetch", appRequest("/", {}, true));
    expect(await offline?.text()).toBe(FIRST);
  });
});
