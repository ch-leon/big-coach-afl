/// <reference lib="webworker" />
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute, type PrecacheEntry } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (PrecacheEntry | string)[] };

const scope = new URL(self.registration.scope);
const assetsPath = new URL('assets/', scope).pathname;
// Reuse the cache from #1690 so existing offline UK installs are recognised.
const ukCacheName = `aussie-uk-pack-${scope.pathname}`;

function isUkChunk(url: URL): boolean {
  return url.origin === scope.origin && !url.search && url.pathname.startsWith(assetsPath)
    && /^uk-[\w-]+\.js$/.test(url.pathname.slice(assetsPath.length));
}

function isJavaScript(response: Response): boolean {
  // A missing chunk can return a 200 with the host's HTML fallback.
  return response.status === 200 && !response.redirected
    && /^(?:text|application)\/(?:java|ecma)script\b/i.test(response.headers.get('content-type') ?? '');
}

const manifest = self.__WB_MANIFEST;
const manifestUrl = (entry: PrecacheEntry | string) => new URL(typeof entry === 'string' ? entry : entry.url, scope);
const ukChunks = manifest.map(manifestUrl).filter(isUkChunk);
const ukChunkUrls = new Set(ukChunks.map(({ href }) => href));
const maxUkEntries = Math.max(4, ukChunks.length * 2);

precacheAndRoute(manifest.filter(entry => !isUkChunk(manifestUrl(entry))));
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html'), {
  denylist: [/\/privacy(?:\.html)?$/],
}));

const expiry = new ExpirationPlugin({ maxEntries: maxUkEntries });
const ukCache = new CacheFirst({
  cacheName: ukCacheName,
  plugins: [{
    cacheWillUpdate: async ({ response }) => isJavaScript(response) ? response : null,
    cachedResponseWillBeUsed: async (options) => {
      if (!options.cachedResponse || !isJavaScript(options.cachedResponse)) return null;
      return expiry.cachedResponseWillBeUsed?.(options) ?? options.cachedResponse;
    },
    ...(expiry.cacheDidUpdate && { cacheDidUpdate: expiry.cacheDidUpdate }),
  }],
});
registerRoute(({ url, request }) => (!request.destination || request.destination === 'script') && isUkChunk(url), ukCache);

async function cacheUkChunks(cache: Cache, chunks: URL[]): Promise<void> {
  // Check the whole pack before writing any new entry. Applying expiration
  // here could evict an active worker's pack if this install never activates.
  const downloads = await Promise.all(chunks.map(async (url) => {
    const cached = await cache.match(url);
    if (cached && isJavaScript(cached)) return;
    const response = await fetch(url, { cache: 'reload', redirect: 'error' });
    if (!isJavaScript(response)) throw new Error(`Invalid UK content pack response: ${url.pathname}`);
    return { url, response };
  }));
  for (const download of downloads) {
    if (download) await cache.put(download.url, download.response);
  }
}

async function prepareUkUpdate(): Promise<void> {
  if (!await caches.has(ukCacheName)) return;
  const cache = await caches.open(ukCacheName);
  if (!(await cache.keys()).some(({ url }) => isUkChunk(new URL(url)))) return;
  // An existing offline pack means this install has used a UK career. Keep
  // the old worker active if the new build's exact pack can't be cached yet.
  await cacheUkChunks(cache, ukChunks);
}

async function trimOldUkChunks(): Promise<void> {
  if (!await caches.has(ukCacheName)) return;
  const cache = await caches.open(ukCacheName);
  const oldChunks = (await cache.keys()).filter(({ url }) => !ukChunkUrls.has(url) && isUkChunk(new URL(url)));
  const excess = Math.max(0, oldChunks.length + ukChunks.length - maxUkEntries);
  for (const old of oldChunks.slice(0, excess)) await cache.delete(old);
}

self.addEventListener('install', (event) => event.waitUntil(prepareUkUpdate()));
self.addEventListener('activate', (event) => event.waitUntil(trimOldUkChunks().catch(() => {
  // Cleanup is best effort if browser storage becomes unavailable.
})));
// The app handles match timing and per-tab reload consent. Keep the existing
// Workbox message so the update bar can activate the waiting worker.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
  // An uncontrolled first page only reports the pack's inner module URL.
  // Workbox caches that URL. Also retain its other lazy chunks for offline use.
  const urls = event.data?.type === 'CACHE_URLS' ? event.data.payload?.urlsToCache : undefined;
  if (!Array.isArray(urls) || !urls.some(url => ukChunkUrls.has(url))) return;
  const otherChunks = ukChunks.filter(({ href }) => !urls.includes(href));
  event.waitUntil(caches.open(ukCacheName).then(cache => cacheUkChunks(cache, otherChunks)));
});
