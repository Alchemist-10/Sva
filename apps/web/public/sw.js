const CACHE_PREFIX = "sva-public-shell-";
const CACHE_FAMILY = `${CACHE_PREFIX}v1-`;
const HOME = new URL("/", self.location.origin).href;
const STATIC_FILE = /^\/_next\/static\/[A-Za-z0-9._/-]+\.(?:css|js|woff2?)$|^\/fonts\/[A-Za-z0-9._-]+\.woff2$/;
// Bundled Indic fallback fonts load from CSS only when a page needs them, so the shell keeps them for offline use.
const FONTS = ["/fonts/NotoSansMalayalam-v2.104.woff2", "/fonts/NotoSansDevanagari-v2.007.woff2"];
const PUBLIC_REQUEST = { credentials: "omit", cache: "reload", redirect: "error" };
let refreshing;

function publicAsset(url) {
  return url.origin === self.location.origin && url.search === "" && STATIC_FILE.test(url.pathname);
}

function linkedAssets(html) {
  const assets = new Set();
  for (const [, path] of html.matchAll(/(?:href|src)="(\/_next\/static\/[^"<>]+)"/g)) {
    const url = new URL(path, HOME);
    if (publicAsset(url)) assets.add(url.href);
  }
  return [...assets];
}

async function storeShell() {
  // Fetch the public document separately from any browser navigation with cookies.
  const response = await fetch(new Request(HOME, { ...PUBLIC_REQUEST, headers: { Accept: "text/html" } }));
  const contentType = response.headers.get("content-type") ?? "";
  const cacheControl = response.headers.get("cache-control") ?? "";
  const vary = response.headers.get("vary") ?? "";
  if (!response.ok || !contentType.startsWith("text/html") || /\b(private|no-store)\b/i.test(cacheControl) ||
      /\b(cookie|authorization)\b|\*/i.test(vary)) {
    throw new Error("The public shell is unavailable.");
  }

  const html = await response.clone().text();
  const assets = linkedAssets(html);
  if (assets.length === 0) throw new Error("The public shell assets are unavailable.");
  for (const path of FONTS) assets.push(new URL(path, HOME).href);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(html));
  const version = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const name = CACHE_FAMILY + version;
  const cache = await caches.open(name);
  if (!(await cache.match(HOME))) {
    try {
      await cache.addAll(assets.map((url) => new Request(url, PUBLIC_REQUEST)));
      // Publish the document only after every required asset is present.
      await cache.put(HOME, response);
    } catch (error) {
      await caches.delete(name);
      throw error;
    }
  }
  return name;
}

function refreshShell() {
  refreshing ??= storeShell().finally(() => { refreshing = undefined; });
  return refreshing;
}

async function latestShell() {
  const names = (await caches.keys()).filter((name) => name.startsWith(CACHE_FAMILY)).reverse();
  for (const name of names) {
    const cache = await caches.open(name);
    if (await cache.match(HOME)) return { name, cache };
  }
  return undefined;
}

async function prune(prefix, keep) {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith(prefix) && name !== keep).map((name) => caches.delete(name)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(refreshShell().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const current = await latestShell();
    if (current) await prune(CACHE_PREFIX, current.name);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || request.headers.has("authorization") || request.headers.has("range")) return;
  const url = new URL(request.url);

  if (request.mode === "navigate" && url.href === HOME) {
    const network = fetch(request);
    event.respondWith(network.catch(async () => (await (await latestShell())?.cache.match(HOME)) ?? Response.error()));
    event.waitUntil(network.then(async (response) => {
      if (response.ok) await prune(CACHE_FAMILY, await refreshShell());
    }).catch(() => {
      // Keep the previous complete shell if this visit or its refresh fails.
    }));
  } else if (publicAsset(url)) {
    event.respondWith((async () => {
      const current = await latestShell();
      return (await current?.cache.match(url.href)) ?? fetch(request);
    })());
  }
});
