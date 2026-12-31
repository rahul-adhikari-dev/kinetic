// Makes the whole site work offline. Speech packs are cached separately by the engine client.
import { assets, immutable, prerendered } from '$app/manifest';
import { self } from '$app/service-worker';

const scope = self.registration.scope;
const url = (path: string) => new URL(path.replace(/^\//, ''), scope).href;

const isFont = (p: string) => /\.woff2?$/.test(p);
// Fonts for 25 scripts are large, so only the interface's own are stored up front; others are kept once used.
const code = immutable.map((f) => f.path).filter((p) => !isFont(p) || /(anybody|instrument-sans)-latin-(standard|wght)/.test(p));
const shell = [...code, ...assets.map((f) => f.path), ...prerendered.map((f) => f.path)].map(url);

// Built file names contain hashes, so the list itself identifies the version.
const version = [...shell.join()].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7) >>> 0;
const CACHE = `kinetic-site-${version.toString(36)}`;

self.addEventListener('install', (e) => {
	e.waitUntil(caches.open(CACHE).then((c) => c.addAll(shell)));
});

self.addEventListener('activate', (e) => {
	e.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((k) => k.startsWith('kinetic-site-') && k !== CACHE).map((k) => caches.delete(k))))
			.then(() => self.clients.claim())
	);
});

/** Video elements ask for byte ranges, which a cached full response has to be cut to. */
async function slice(res: Response, range: string): Promise<Response> {
	const [, from, to] = /bytes=(\d+)-(\d*)/.exec(range) ?? [];
	if (from === undefined || res.status !== 200) return res;
	const blob = await res.blob();
	const start = Number(from);
	const end = to ? Math.min(Number(to), blob.size - 1) : blob.size - 1;
	return new Response(blob.slice(start, end + 1), {
		status: 206,
		headers: {
			'content-type': res.headers.get('content-type') ?? 'application/octet-stream',
			'content-range': `bytes ${start}-${end}/${blob.size}`,
			'content-length': String(end - start + 1),
			'accept-ranges': 'bytes'
		}
	});
}

self.addEventListener('fetch', (e) => {
	const { request } = e;
	if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
	const range = request.headers.get('range');
	const page = request.mode === 'navigate';

	e.respondWith(
		(async () => {
			const cache = await caches.open(CACHE);
			const saved = await cache.match(request.url, { ignoreSearch: page });
			// Pages come from the network when possible, so a new release shows up on the next visit.
			if (saved && !page) return range ? slice(saved, range) : saved;
			try {
				const res = await fetch(request);
				if (res.status === 200 && isFont(new URL(request.url).pathname)) void cache.put(request.url, res.clone());
				return res;
			} catch (err) {
				if (saved) return saved;
				throw err;
			}
		})()
	);
});
