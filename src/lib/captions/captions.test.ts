import { describe, expect, it } from 'vitest';
import type { Word } from '../types';
import { MIN_LENGTH, retext, retime, wordAt } from './edit';
import { group, phraseAt } from './group';
import { segment } from './segment';
import { LANGUAGES, MAIN_LANGUAGES, fromBrowser, tagFor } from '../langs';
import { visualOrder } from './bidi';
import { stamp, toSrt } from './srt';

const words = (...list: [string, number, number][]): Word[] =>
	list.map(([text, start, end], id) => ({ id, text, start, end, loud: 0.5 }));
const wide = { maxWords: 9, maxChars: 99 };
const texts = (p: { words: Word[] }[]) => p.map((x) => x.words.map((w) => w.text).join(' '));

describe('group', () => {
	it('breaks at sentence ends, including the Hindi danda', () => {
		expect(texts(group(words(['Go.', 0, 0.2], ['Now', 0.2, 0.4]), wide))).toEqual(['Go.', 'Now']);
		expect(texts(group(words(['है।', 0, 0.2], ['अब', 0.2, 0.4]), wide))).toEqual(['है।', 'अब']);
	});
	it('breaks at long pauses and size limits', () => {
		expect(texts(group(words(['a', 0, 0.2], ['b', 1, 1.2]), wide))).toEqual(['a', 'b']);
		expect(texts(group(words(['a', 0, 1], ['b', 1, 2], ['c', 2, 3]), { maxWords: 2, maxChars: 99 }))).toEqual(['a b', 'c']);
	});
	it('never separates a joined word', () => {
		const ws = words(['a', 0, 1], ['b', 1, 2]);
		ws[1].join = true;
		expect(group(ws, { maxWords: 1, maxChars: 1 })).toHaveLength(1);
	});
	it('lingers, but not into the next phrase', () => {
		const p = group(words(['Hi.', 0, 1], ['You', 1.2, 2]), wide);
		expect(p[0].end).toBeCloseTo(1.2);
		expect(p[1].end).toBeCloseTo(2.5);
		expect(phraseAt(p, 1.2)).toBe(p[1]);
		expect(phraseAt(p, 3)).toBeNull();
	});
	it('handles no words', () => {
		expect(group([], wide)).toEqual([]);
		expect(phraseAt([], 1)).toBeNull();
	});
});

describe('retime', () => {
	const ws = words(['a', 0, 1], ['b', 1.5, 2], ['c', 3, 4]);
	it('stops at neighbours and the clip', () => {
		expect(retime(ws, 1, 'start', 0.2, 5)[1].start).toBe(1);
		expect(retime(ws, 1, 'end', 9, 5)[1].end).toBe(3);
		expect(retime(ws, 2, 'end', 9, 5)[2].end).toBe(5);
	});
	it('keeps a minimum length', () => {
		expect(retime(ws, 1, 'end', 0, 5)[1].end).toBeCloseTo(1.5 + MIN_LENGTH);
	});
	it('moves a whole word without changing its length', () => {
		const w = retime(ws, 1, 'both', 9, 5)[1];
		expect([w.start, w.end]).toEqual([2.5, 3]);
	});
	it('does not modify its input', () => {
		retime(ws, 1, 'end', 2.5, 5);
		expect(ws[1].end).toBe(2);
	});
});

describe('retext', () => {
	const ws = words(['a', 0, 1], ['bb', 1, 2]);
	it('removes a word when emptied', () => expect(retext(ws, 0, '  ')).toHaveLength(1));
	it('splits time between several words', () => {
		const r = retext(ws, 1, 'one three');
		expect(r.map((w) => w.text)).toEqual(['a', 'one', 'three']);
		expect(r[1].end).toBeCloseTo(1.375);
		expect(r[2].end).toBe(2);
		expect(new Set(r.map((w) => w.id)).size).toBe(3);
	});
	it('finds the word being spoken', () => {
		expect(wordAt(ws, 1.5)?.text).toBe('bb');
		expect(wordAt(ws, 2)).toBeNull();
	});
});

describe('srt', () => {
	it('rolls milliseconds over correctly', () => {
		expect(stamp(59.9996)).toBe('00:01:00,000');
		expect(stamp(3661.5)).toBe('01:01:01,500');
	});
	it('numbers cues', () => {
		expect(toSrt(group(words(['Hi', 0, 1], ['there.', 1, 2]), wide))).toBe('1\n00:00:00,000 --> 00:00:02,500\nHi there.\n');
	});
});

describe('segment', () => {
	it('merges timed characters into words and keeps punctuation attached', () => {
		const raw = [...'你好世界。'].map((text, i) => ({ text, start: i, end: i + 1, ...(i ? { join: true } : {}) }));
		const r = segment(raw, 'zh');
		expect(r.map((w) => w.text).join('')).toBe('你好世界。');
		expect(r.at(-1)!.text).toBe('世界。');
		expect(r.at(-1)).toMatchObject({ start: 2, end: 4, join: true });
	});
	it('splits an unspaced phrase that arrives as one unit', () => {
		const r = segment([{ text: 'สวัสดีครับ', start: 0, end: 1 }], 'th');
		expect(r.length).toBeGreaterThan(1);
		expect(r[0].end).toBeCloseTo(r[1].start);
	});
	it('keeps a two-part Thai vowel in one piece', () => {
		const r = segment([{ text: 'มาท\u0e4d', start: 0, end: 1 }, { text: '\u0e32วิดีโอ', start: 1, end: 2, join: true }], 'th');
		expect(r.some((w) => /^[\u0e30-\u0e3a\u0e47-\u0e4e]/.test(w.text))).toBe(false);
		expect(r.map((w) => w.text).join('')).toBe('มาทำวิดีโอ');
	});
	it('leaves spaced languages alone', () => {
		const raw = [{ text: 'It', start: 0, end: 1 }, { text: '’s', start: 1, end: 2, join: true }];
		expect(segment(raw, 'en')).toEqual(raw);
	});
	it('lets unspaced phrases break at size limits', () => {
		const ws = words(['世界', 0, 1], ['和平', 1, 2]);
		ws[1].join = true;
		expect(group(ws, { maxWords: 9, maxChars: 5 })).toHaveLength(2);
	});
});

describe('visualOrder', () => {
	const order = (rtl: boolean, ...t: string[]) => visualOrder(t.map((text) => ({ text })), (w) => w.text, rtl).map((w) => w.text);
	it('keeps left-to-right text as is', () => expect(order(false, 'a', 'b')).toEqual(['a', 'b']));
	it('reverses right-to-left words but not the English inside them', () => {
		expect(order(true, 'سلام', 'Google', 'Maps', 'خوب')).toEqual(['خوب', 'Google', 'Maps', 'سلام']);
	});
});

describe('languages', () => {
	it('has every language, each code once', () => {
		expect(MAIN_LANGUAGES).toHaveLength(73);
		expect(new Set(LANGUAGES.map((l) => l.code)).size).toBe(LANGUAGES.length);
	});
	it('gives Intl a tag it accepts for all of them', () => {
		for (const l of LANGUAGES) expect(() => new Intl.Segmenter(tagFor(l.code)), l.code).not.toThrow();
	});
	it('reads browser preferences', () => {
		expect(fromBrowser(['pt-BR'])).toBe('pt');
		expect(fromBrowser(['zh-TW'])).toBe('zh-Hant');
		expect(fromBrowser(['xx', 'nb-NO'])).toBe('no-Bokmål');
		expect(fromBrowser(['xx'])).toBe('en');
	});
});
