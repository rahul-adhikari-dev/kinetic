/// <reference lib="webworker" />
// Drives tinyasr's C API (compiled to WebAssembly). One model is loaded at a time.
import type { RawWord } from '../types';

export type Request =
	| { type: 'init'; wasm: ArrayBuffer; vad: ArrayBuffer }
	| { type: 'model'; key: string; buf: ArrayBuffer }
	| { type: 'detect'; model?: ArrayBuffer; pcm: Float32Array<ArrayBuffer>; candidates: string }
	| { type: 'file'; lang: string; pcm: Float32Array<ArrayBuffer> }
	| { type: 'live-start'; lang: string }
	| { type: 'live-audio'; pcm: Float32Array<ArrayBuffer> }
	| { type: 'live-stop' };

export type LiveEvent =
	| { type: 'commit' | 'replace'; words: RawWord[] }
	| { type: 'partial'; open: RawWord[]; tail: RawWord[] }
	| { type: 'eou'; at: number; p: number };

export type Response =
	| { type: 'ready' }
	| { type: 'loaded'; key: string }
	| { type: 'detected'; lang: string | null }
	| { type: 'words'; words: RawWord[]; progress: number }
	| { type: 'done' }
	| { type: 'live'; events: LiveEvent[] }
	| { type: 'live-stopped' }
	| { type: 'error'; message: string };

interface Exports {
	memory: WebAssembly.Memory;
	tinyasr_alloc(n: number): number;
	tinyasr_dealloc(p: number, n: number): void;
	tinyasr_clock(): number;
	tinyasr_load(a: number, an: number, v: number, vn: number, err: number, en: number): number;
	tinyasr_free(m: number): void;
	tinyasr_session_new(m: number, lang: number, clock: number, beam: number, low: number, err: number, en: number): number;
	tinyasr_session_push(s: number, p: number, n: number): number;
	tinyasr_session_finish(s: number): number;
	tinyasr_session_free(s: number): void;
	tinyasr_file_new(m: number, lang: number, beam: number, err: number, en: number): number;
	tinyasr_file_push(f: number, p: number, n: number): void;
	tinyasr_file_finish(f: number): void;
	tinyasr_file_next(f: number): number;
	tinyasr_file_position(f: number): number;
	tinyasr_file_free(f: number): void;
	tinylid_load(p: number, n: number): number;
	tinylid_set_vad(m: number, p: number, n: number): number;
	tinylid_detect(m: number, pcm: number, n: number, candidates: number, out: number, outLen: number, p: number): number;
}

const ERR = 512;
const DEFAULT_BEAM = 0;
const FILE_CHUNK = 16000 * 5;

let x: Exports;
let vad: Uint8Array;
let model = 0;
let detector = 0;
let session = 0;

const mem = () => new Uint8Array(x.memory.buffer);
const send = (r: Response) => postMessage(r);

function readString(p: number): string {
	if (!p) return '';
	const m = mem();
	let e = p;
	while (m[e]) e++;
	return new TextDecoder().decode(m.slice(p, e));
}

function withBytes<T>(bytes: Uint8Array, use: (p: number) => T): T {
	const p = x.tinyasr_alloc(bytes.length);
	mem().set(bytes, p);
	try {
		return use(p);
	} finally {
		x.tinyasr_dealloc(p, bytes.length);
	}
}

const withPcm = <T>(pcm: Float32Array, use: (p: number) => T) =>
	withBytes(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength), use);

const withString = <T>(s: string, use: (p: number) => T) => withBytes(new TextEncoder().encode(s + '\0'), use);

/** Calls something that returns a pointer, or 0 with a reason written to an error buffer. */
function create(make: (err: number) => number): number {
	const err = x.tinyasr_alloc(ERR);
	mem()[err] = 0;
	const p = make(err);
	const reason = readString(err);
	x.tinyasr_dealloc(err, ERR);
	if (!p) throw new Error(reason || 'The speech engine could not start.');
	return p;
}

function endSession() {
	if (session) x.tinyasr_session_free(session);
	session = 0;
}

function transcribe(lang: string, pcm: Float32Array) {
	const f = withString(lang, (l) => create((e) => x.tinyasr_file_new(model, l, DEFAULT_BEAM, e, ERR)));
	const total = Math.max(pcm.length / 16000, 0.001);
	const drain = () => {
		for (let r; (r = x.tinyasr_file_next(f)); ) {
			const words = JSON.parse(readString(r)) as RawWord[];
			send({ type: 'words', words, progress: Math.min(1, x.tinyasr_file_position(f) / total) });
		}
	};
	try {
		for (let at = 0; at < pcm.length; at += FILE_CHUNK) {
			const part = pcm.subarray(at, at + FILE_CHUNK);
			withPcm(part, (p) => x.tinyasr_file_push(f, p, part.length));
			drain();
		}
		x.tinyasr_file_finish(f);
		drain();
	} finally {
		x.tinyasr_file_free(f);
	}
	send({ type: 'done' });
}

self.onmessage = async (ev: MessageEvent<Request>) => {
	const m = ev.data;
	try {
		switch (m.type) {
			case 'init': {
				vad = new Uint8Array(m.vad);
				const { instance } = await WebAssembly.instantiate(m.wasm, { env: { now: () => performance.now() / 1000 } });
				x = instance.exports as unknown as Exports;
				send({ type: 'ready' });
				break;
			}
			case 'model': {
				endSession();
				if (model) x.tinyasr_free(model);
				model = 0;
				const asr = new Uint8Array(m.buf);
				model = withBytes(asr, (a) =>
					withBytes(vad, (v) => create((e) => x.tinyasr_load(a, asr.length, v, vad.length, e, ERR)))
				);
				send({ type: 'loaded', key: m.key });
				break;
			}
			case 'detect': {
				if (!detector && m.model) {
					const bytes = new Uint8Array(m.model);
					detector = withBytes(bytes, (p) => x.tinylid_load(p, bytes.length));
					if (!detector) throw new Error('The language detector could not start. Choose the language yourself.');
					withBytes(vad, (p) => x.tinylid_set_vad(detector, p, vad.length));
				}
				const lang = withPcm(m.pcm, (pcm) =>
					withString(m.candidates, (c) =>
						withBytes(new Uint8Array(32), (out) =>
							x.tinylid_detect(detector, pcm, m.pcm.length, c, out, 32, 0) === 1 ? readString(out) : null
						)
					)
				);
				send({ type: 'detected', lang });
				break;
			}
			case 'file':
				transcribe(m.lang, m.pcm);
				break;
			case 'live-start':
				endSession();
				session = withString(m.lang, (l) =>
					create((e) => x.tinyasr_session_new(model, l, x.tinyasr_clock(), 1, 0, e, ERR))
				);
				break;
			case 'live-audio':
				if (session) {
					const json = withPcm(m.pcm, (p) => readString(x.tinyasr_session_push(session, p, m.pcm.length)));
					send({ type: 'live', events: JSON.parse(json) });
				}
				break;
			case 'live-stop':
				if (session) send({ type: 'live', events: JSON.parse(readString(x.tinyasr_session_finish(session))) });
				endSession();
				send({ type: 'live-stopped' });
				break;
		}
	} catch (e) {
		send({ type: 'error', message: e instanceof Error ? e.message : String(e) });
	}
};
