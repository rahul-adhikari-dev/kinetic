import type { RawWord } from '../types';

/** Scripts written without spaces: the engine times each character or syllable, not each word. */
export const UNSPACED = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Thai}\p{sc=Lao}\p{sc=Khmer}\p{sc=Myanmar}]/u;

/** Thai and Lao "am" can arrive as two characters, which word splitting would tear apart. */
const SPLIT_VOWEL = /\u0e4d\u0e32$|\u0ecd\u0eb2$/;

/**
 * Regroups unspaced text into real words, so captions show "世界" rather than "世" then "界".
 * Spaced languages pass through unchanged.
 */
export function segment(raw: RawWord[], locale: string): RawWord[] {
	const out: RawWord[] = [];
	const splitter = new Intl.Segmenter(locale, { granularity: 'word' });

	for (let i = 0; i < raw.length; ) {
		const run = [raw[i++]];
		while (i < raw.length && raw[i].join) run.push(raw[i++]);
		const text = run.map((w) => w.text).join('');
		if (!UNSPACED.test(text)) {
			out.push(...run);
			continue;
		}
		// The time at any character offset, interpolated inside the unit that contains it.
		const timeAt = (offset: number, edge: 'start' | 'end') => {
			let at = 0;
			for (const w of run) {
				const next = at + w.text.length;
				if (edge === 'start' ? offset < next : offset <= next) {
					return w.start + ((w.end - w.start) * (offset - at)) / w.text.length;
				}
				at = next;
			}
			return run[run.length - 1].end;
		};
		const first = out.length;
		for (const s of splitter.segment(text)) {
			const prev = out[out.length - 1];
			// Punctuation stays with the word before it.
			if (!s.isWordLike && out.length > first) prev.text += s.segment;
			else if (out.length > first && SPLIT_VOWEL.test(prev.text + s.segment.slice(0, 1))) {
				prev.text += s.segment;
				prev.end = timeAt(s.index + s.segment.length, 'end');
			} else {
				out.push({
					text: s.segment,
					start: timeAt(s.index, 'start'),
					end: timeAt(s.index + s.segment.length, 'end'),
					...(out.length > first || run[0].join ? { join: true } : {})
				});
			}
		}
	}
	return out.map((w) => (UNSPACED.test(w.text) ? { ...w, text: w.text.replace(/\u0e4d\u0e32/g, '\u0e33').replace(/\u0ecd\u0eb2/g, '\u0eb3') } : w));
}
