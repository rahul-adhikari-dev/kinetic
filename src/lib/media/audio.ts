import { ALL_FORMATS, AudioBufferSink, BlobSource, Input } from 'mediabunny';
import { segment } from '../captions/segment';
import { tagFor } from '../langs';
import type { RawWord, Word } from '../types';

export const RATE = 16000;
export const MAX_SECONDS = 180;

export interface ClipInfo {
	duration: number;
	width: number;
	height: number;
}

/** A problem the person can act on; its message is shown as is. */
export class ClipError extends Error {}

export async function readClip(file: Blob): Promise<{ info: ClipInfo; pcm: Float32Array<ArrayBuffer> }> {
	const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
	try {
		const [video, audio] = await Promise.all([input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack()]).catch(() => {
			throw new ClipError('This file could not be read as a video. Try an MP4, MOV or WebM.');
		});
		if (!video) throw new ClipError('This file has no picture. Choose a video instead.');
		if (!audio) throw new ClipError('This video has no sound, so there is nothing to caption. Choose one with speech.');
		const duration = await input.computeDuration();
		if (duration > MAX_SECONDS + 1) {
			const m = Math.floor(duration / 60);
			const s = String(Math.floor(duration % 60)).padStart(2, '0');
			throw new ClipError(`This video is ${m}:${s} long and the limit is 3:00. Trim it and choose it again.`);
		}
		if (!(await video.canDecode()) || !(await audio.canDecode())) {
			throw new ClipError('This browser cannot open that video format. Save it as an H.264 MP4 and choose it again.');
		}
		const [width, height] = await Promise.all([video.getDisplayWidth(), video.getDisplayHeight()]);

		// Every buffer is placed at its own timestamp, so audio that starts late or has gaps stays in sync.
		const ctx = new OfflineAudioContext(1, Math.max(1, Math.ceil(duration * RATE)), RATE);
		for await (const { buffer, timestamp } of new AudioBufferSink(audio).buffers()) {
			const node = new AudioBufferSourceNode(ctx, { buffer });
			node.connect(ctx.destination);
			if (timestamp >= 0) node.start(timestamp);
			else if (-timestamp < buffer.duration) node.start(0, -timestamp);
		}
		const pcm = (await ctx.startRendering()).getChannelData(0);
		return { info: { duration, width, height }, pcm };
	} finally {
		input.dispose();
	}
}

/** Loudest sample in each of `count` equal slices, scaled so the peak is 1. */
export function peaks(pcm: Float32Array, count: number): Float32Array {
	const out = new Float32Array(count);
	const step = pcm.length / count;
	let top = 1e-4;
	for (let i = 0; i < count; i++) {
		const end = Math.min(pcm.length, Math.floor((i + 1) * step));
		for (let k = Math.floor(i * step); k < end; k++) out[i] = Math.max(out[i], Math.abs(pcm[k]));
		top = Math.max(top, out[i]);
	}
	return out.map((v) => v / top);
}

function rms(pcm: Float32Array, start: number, end: number) {
	const a = Math.max(0, Math.floor(start * RATE));
	const b = Math.min(pcm.length, Math.ceil(end * RATE));
	let sum = 0;
	for (let i = a; i < b; i++) sum += pcm[i] * pcm[i];
	return b > a ? Math.sqrt(sum / (b - a)) : 0;
}

const HOLD = 0.35;
const TAIL = 0.12;

/** Turns raw recognition into editable words: real word units, ids, loudness, and no flickering gaps. */
export function toWords(raw: RawWord[], pcm: Float32Array, lang: string): Word[] {
	const spoken = segment(
		raw.map((w) => ({ ...w, text: w.text.trim() })).filter((w) => w.text),
		tagFor(lang)
	);
	const level = spoken.map((w) => rms(pcm, w.start, w.end));
	const sorted = [...level].sort((a, b) => a - b);
	const lo = sorted[Math.floor(sorted.length * 0.05)] ?? 0;
	const hi = sorted[Math.floor(sorted.length * 0.95)] ?? 1;
	return spoken.map((w, i) => {
		// Word ends are often reported early; hold each word until the next one when they are close.
		const next = spoken[i + 1]?.start ?? pcm.length / RATE;
		const end = next - w.end <= HOLD ? next : w.end + TAIL;
		return {
			id: i,
			text: w.text,
			start: w.start,
			end: Math.max(end, w.start + 0.05),
			loud: hi > lo ? Math.min(1, Math.max(0, (level[i] - lo) / (hi - lo))) : 0.5,
			...(w.join ? { join: true } : {})
		};
	});
}
