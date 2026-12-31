import type { Word } from '../types';

export const MIN_LENGTH = 0.05;

/** Moves one edge of a word, or the whole word, without crossing its neighbours or the clip. */
export function retime(words: Word[], id: number, edge: 'start' | 'end' | 'both', to: number, duration: number): Word[] {
	const i = words.findIndex((w) => w.id === id);
	if (i < 0) return words;
	const w = words[i];
	const floor = words[i - 1]?.end ?? 0;
	const ceil = words[i + 1]?.start ?? duration;
	const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(Math.max(a, b), v));
	let { start, end } = w;
	if (edge === 'start') start = clamp(to, Math.min(floor, start), end - MIN_LENGTH);
	else if (edge === 'end') end = clamp(to, start + MIN_LENGTH, Math.max(ceil, end));
	else {
		const len = end - start;
		start = clamp(to, Math.min(floor, start), Math.max(ceil, end) - len);
		end = start + len;
	}
	return words.with(i, { ...w, start, end });
}

/**
 * Replaces a word's text. Empty text removes the word; several words share the original's time,
 * split by length.
 */
export function retext(words: Word[], id: number, text: string): Word[] {
	const i = words.findIndex((w) => w.id === id);
	if (i < 0) return words;
	const w = words[i];
	const parts = text.trim().split(/\s+/).filter(Boolean);
	if (parts.length === 0) return words.toSpliced(i, 1);
	if (parts.length === 1) return words.with(i, { ...w, text: parts[0] });
	const chars = parts.reduce((n, p) => n + p.length, 0);
	let nextId = Math.max(...words.map((v) => v.id)) + 1;
	let at = w.start;
	const split = parts.map((part, k) => {
		const start = at;
		at = k === parts.length - 1 ? w.end : at + ((w.end - w.start) * part.length) / chars;
		return { id: k ? nextId++ : w.id, text: part, start, end: at, loud: w.loud, ...(k === 0 && w.join ? { join: true } : {}) };
	});
	return words.toSpliced(i, 1, ...split);
}

export const wordAt = (words: Word[], t: number) => words.findLast((w) => w.start <= t && t < w.end) ?? null;

/** A moment just inside the word, once its entrance has played, so jumping to it shows it. */
export const showing = (w: Word) => w.start + Math.min(0.2, (w.end - w.start) / 2);
