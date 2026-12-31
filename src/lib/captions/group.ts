import type { Word } from '../types';
import { UNSPACED } from './segment';

export interface Phrase {
	words: Word[];
	start: number;
	/** When the phrase leaves the screen; never after the next one starts. */
	end: number;
}

export interface GroupRules {
	maxWords: number;
	maxChars: number;
}

const CLAUSE_END = /[,،、，;؛:]$/u;
const PAUSE = 0.6;
const LINGER = 0.5;
const SENTENCE_END = /[.!?।॥…。！？؟۔។။።՞։][\s"'”’»」』)]*$/u;

export const joinText = (words: Pick<Word, 'text' | 'join'>[]) =>
	words.reduce((s, w, i) => s + (i && !w.join ? ' ' : '') + w.text, '');

/** East Asian characters take about twice the room of a Latin letter. */
export const widthOf = (text: string) =>
	[...text].reduce((n, c) => n + (/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]/u.test(c) ? 2 : /\p{M}/u.test(c) ? 0 : 1), 0);

/** Splits words into on-screen phrases at sentence ends, long clauses, pauses and the style's size limits. */
export function group(words: Word[], rules: GroupRules): Phrase[] {
	const out: Word[][] = [];
	for (const w of words) {
		const cur = out.at(-1);
		const prev = cur?.at(-1);
		const breaks =
			!cur ||
			!prev ||
			(!(w.join && !UNSPACED.test(w.text)) &&
				(cur.length >= rules.maxWords ||
					widthOf(joinText([...cur, w])) > rules.maxChars ||
					w.start - prev.end > PAUSE ||
					SENTENCE_END.test(prev.text) ||
					(CLAUSE_END.test(prev.text) && widthOf(joinText(cur)) >= rules.maxChars * 0.6)));
		if (breaks) out.push([w]);
		else cur.push(w);
	}
	return out.map((ws, i) => {
		const spokenUntil = ws[ws.length - 1].end;
		const next = out[i + 1]?.[0].start ?? Infinity;
		return { words: ws, start: ws[0].start, end: Math.max(spokenUntil, Math.min(spokenUntil + LINGER, next)) };
	});
}

/** The phrase on screen at `t`. The later one wins if they touch. */
export function phraseAt(phrases: Phrase[], t: number): Phrase | null {
	let lo = 0;
	let hi = phrases.length - 1;
	let found = -1;
	while (lo <= hi) {
		const mid = (lo + hi) >> 1;
		if (phrases[mid].start <= t) {
			found = mid;
			lo = mid + 1;
		} else hi = mid - 1;
	}
	return found >= 0 && t < phrases[found].end ? phrases[found] : null;
}
