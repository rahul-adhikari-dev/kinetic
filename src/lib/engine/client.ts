import { asset } from '$app/paths';
import { LANGUAGES, language } from '../langs';
import type { RawWord } from '../types';
import type { LiveEvent, Request, Response as Reply } from './worker';

// Pinned, so an upstream update can never break or silently change recognition.
const MODELS =
	'https://huggingface.co/TelegramMessenger/TinyASR/resolve/0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239/models/';
const CACHE = 'kinetic-speech-v1';

// i8x16.relaxed_swizzle: validates only where relaxed SIMD is supported.
const RELAXED = new Uint8Array([
	0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 15, 1, 13, 0, 65, 1, 253, 15, 65, 2, 253, 15,
	253, 128, 2, 11
]);

/** Files shipped with the site; the service worker keeps these. */
async function fetchOwn(url: string): Promise<ArrayBuffer> {
	const res = await fetch(url).catch(() => null);
	if (!res?.ok) throw new Error('The speech engine could not be loaded. Check your connection and try again.');
	return res.arrayBuffer();
}

/** Speech packs: pinned URLs, so a stored copy never goes stale. */
async function download(url: string, onProgress?: (p: number) => void): Promise<ArrayBuffer> {
	const cache = await caches.open(CACHE);
	let res = await cache.match(url);
	if (!res) {
		const net = await fetch(url).catch(() => null);
		if (!net?.ok || !net.body) {
			throw new Error('The speech pack could not be downloaded. Check your connection and try again.');
		}
		const total = Number(net.headers.get('content-length')) || 0;
		let got = 0;
		const counted = net.body.pipeThrough(
			new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
				transform(chunk, c) {
					got += chunk.length;
					if (total) onProgress?.(Math.min(1, got / total));
					c.enqueue(chunk);
				}
			})
		);
		const bytes = await new Response(counted).arrayBuffer();
		res = new Response(bytes);
		// Storage can be full or blocked; recognition still works, it just downloads again next time.
		await cache.put(url, res.clone()).catch(() => {});
	}
	onProgress?.(1);
	return res.arrayBuffer();
}

/** Servers differ on whether .gz files arrive already unpacked, so look at the bytes. */
async function gunzip(buf: ArrayBuffer): Promise<ArrayBuffer> {
	const b = new Uint8Array(buf, 0, 2);
	if (b[0] !== 0x1f || b[1] !== 0x8b) return buf;
	return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

class Engine {
	#worker: Worker | null = null;
	#starting: Promise<void> | null = null;
	#pack = '';
	#detector = false;
	#queue: Promise<unknown> = Promise.resolve();

	#start(): Promise<void> {
		this.#starting ??= (async () => {
			const wasmFile = WebAssembly.validate(RELAXED) ? 'tinyasr-relaxed.wasm' : 'tinyasr.wasm';
			const [wasm, vad] = await Promise.all([fetchOwn(asset(`engine/${wasmFile}`)), fetchOwn(asset('engine/silero_vad.onnx.gz')).then(gunzip)]);
			this.#worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
			await this.#ask({ type: 'init', wasm, vad }, 'ready', [wasm, vad]);
		})().catch((e) => {
			this.#starting = null;
			this.#worker?.terminate();
			this.#worker = null;
			throw e;
		});
		return this.#starting;
	}

	#ask(req: Request, until: Reply['type'], transfer: Transferable[] = [], each?: (r: Reply) => void) {
		const w = this.#worker!;
		return new Promise<void>((resolve, reject) => {
			const stop = () => {
				w.removeEventListener('message', onMessage);
				w.removeEventListener('error', onError);
			};
			const onMessage = (ev: MessageEvent<Reply>) => {
				each?.(ev.data);
				if (ev.data.type === until) (stop(), resolve());
				else if (ev.data.type === 'error') (stop(), reject(new Error(ev.data.message)));
			};
			const onError = () => (stop(), reject(new Error('The speech engine stopped. Reload the page and try again.')));
			w.addEventListener('message', onMessage);
			w.addEventListener('error', onError);
			w.postMessage(req, transfer);
		});
	}

	/** Runs jobs one after another: they share a single model. */
	#serial<T>(job: () => Promise<T>): Promise<T> {
		const run = this.#queue.then(job, job);
		this.#queue = run.catch(() => {});
		return run;
	}

	async #load(lang: string, onProgress?: (p: number) => void) {
		await this.#start();
		const { pack } = language(lang);
		if (this.#pack === pack) return onProgress?.(1);
		const buf = await gunzip(await download(`${MODELS}${pack}.tzf.gz`, onProgress));
		this.#pack = '';
		await this.#ask({ type: 'model', key: pack, buf }, 'loaded', [buf]);
		this.#pack = pack;
	}

	/** The language spoken in a clip, or null when no speech is heard. */
	detect(pcm: Float32Array<ArrayBuffer>): Promise<string | null> {
		return this.#serial(async () => {
			await this.#start();
			const model = this.#detector ? undefined : await gunzip(await download(MODELS + 'tinylid.bin.gz'));
			let found: string | null = null;
			await this.#ask(
				{ type: 'detect', model, pcm: pcm.slice(0, 16000 * 60), candidates: LANGUAGES.map((l) => l.code).join(',') },
				'detected',
				model ? [model] : [],
				(r) => {
					if (r.type === 'detected') found = r.lang;
				}
			);
			this.#detector = true;
			return found;
		});
	}

	transcribe(
		pcm: Float32Array<ArrayBuffer>,
		lang: string,
		on: { download?: (p: number) => void; progress?: (p: number) => void } = {}
	): Promise<RawWord[]> {
		return this.#serial(async () => {
			await this.#load(lang, on.download);
			const words: RawWord[] = [];
			await this.#ask({ type: 'file', lang, pcm }, 'done', [], (r) => {
				if (r.type === 'words') {
					words.push(...r.words);
					on.progress?.(r.progress);
				}
			});
			return words;
		});
	}

	/** Starts live recognition. Feed it 16 kHz mono audio; `stop` settles the last words. */
	live(lang: string, onEvents: (e: LiveEvent[]) => void, onDownload?: (p: number) => void) {
		return this.#serial(async () => {
			await this.#load(lang, onDownload);
			const w = this.#worker!;
			const listen = (ev: MessageEvent<Reply>) => {
				if (ev.data.type === 'live') onEvents(ev.data.events);
			};
			w.addEventListener('message', listen);
			w.postMessage({ type: 'live-start', lang } satisfies Request);
			return {
				push: (pcm: Float32Array<ArrayBuffer>) => w.postMessage({ type: 'live-audio', pcm } satisfies Request),
				stop: async () => {
					await this.#ask({ type: 'live-stop' }, 'live-stopped').finally(() => w.removeEventListener('message', listen));
				}
			};
		});
	}
}

export const engine = new Engine();
