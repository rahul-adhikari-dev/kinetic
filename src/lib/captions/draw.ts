// One function draws every caption frame, for the preview and for the exported file alike.
import type { Word } from '../types';
import { fontFor, isRtl, leadingFor } from '../langs';
import { visualOrder } from './bidi';
import { group, phraseAt, widthOf, type GroupRules, type Phrase } from './group';

export type StyleId = 'marquee' | 'matinee' | 'stack' | 'placard' | 'echo';

export interface Look {
	style: StyleId;
	accent: string;
	/** Vertical centre of the captions, 0 (top) to 1 (bottom). */
	y: number;
	/** 0.6–1.4 */
	size: number;
	/** Language code: decides fonts, line height and reading direction. */
	lang: string;
}

export const STYLES: { id: StyleId; name: string; note: string; rules: GroupRules }[] = [
	{ id: 'marquee', name: 'Marquee', note: 'One word at a time, stretched to fill the frame', rules: { maxWords: 1, maxChars: 99 } },
	{ id: 'stack', name: 'Stack', note: 'Words lock together into a solid block', rules: { maxWords: 6, maxChars: 30 } },
	{ id: 'matinee', name: 'Matinee', note: 'Classic subtitles that fill in as you speak', rules: { maxWords: 7, maxChars: 34 } },
	{ id: 'placard', name: 'Placard', note: 'Each word lands on its own card', rules: { maxWords: 5, maxChars: 26 } },
	{ id: 'echo', name: 'Echo', note: 'The spoken word leaves outlines behind', rules: { maxWords: 3, maxChars: 18 } }
];

export const ACCENTS = ['#ffe14d', '#ff9ec4', '#7fe3ff', '#ff6a3d', '#ffffff'];
export const DEFAULT_LOOK: Look = { style: 'stack', accent: ACCENTS[0], y: 0.7, size: 1, lang: 'en' };

export const phrasesFor = (words: Word[], style: StyleId) => group(words, STYLES.find((s) => s.id === style)!.rules);

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const DARK = '#2a0710';
const LIGHT = '#fff8f4';

/** Canvas only accepts named widths, so pick the nearest and scale the remainder. */
const WIDTHS: [number, CanvasFontStretch][] = [
	[50, 'ultra-condensed'],
	[62.5, 'extra-condensed'],
	[75, 'condensed'],
	[87.5, 'semi-condensed'],
	[100, 'normal'],
	[112.5, 'semi-expanded'],
	[125, 'expanded'],
	[150, 'extra-expanded']
];

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOut = (t: number) => 1 - (1 - clamp(t)) ** 3;
const spring = (t: number) => {
	const p = clamp(t) - 1;
	return 1 + 2.4 * p ** 3 + 1.4 * p ** 2;
};
const weightOf = (w: Word) => Math.round(lerp(560, 900, w.loud));

// Set at the start of every drawCaptions call; drawing is synchronous, so calls never overlap.
let family = '';
let rtl = false;
let leading = 1;

function setFont(ctx: Ctx, size: number, weight: number, width: number): number {
	const near = WIDTHS.reduce((a, b) => (Math.abs(b[0] - width) < Math.abs(a[0] - width) ? b : a));
	ctx.font = `${weight} ${size}px ${family}`;
	ctx.fontStretch = near[1];
	return width / near[0];
}

function measure(ctx: Ctx, text: string, size: number, weight: number, width: number) {
	const sx = setFont(ctx, size, weight, width);
	return ctx.measureText(text).width * sx;
}

interface Paint {
	fill?: string;
	stroke?: string;
	line?: number;
	alpha?: number;
	shadow?: boolean;
}

/** Draws text centred on (cx, cy), at a font width and an extra scale. */
function put(ctx: Ctx, text: string, cx: number, cy: number, size: number, weight: number, width: number, scale: number, p: Paint) {
	if (scale <= 0.01) return;
	ctx.save();
	ctx.globalAlpha = p.alpha ?? 1;
	ctx.translate(cx, cy);
	const sx = setFont(ctx, size, weight, width);
	ctx.scale(sx * scale, scale);
	ctx.direction = rtl ? 'rtl' : 'ltr';
	ctx.textAlign = 'center';
	ctx.textBaseline = 'alphabetic';
	const y = size * 0.35;
	if (p.shadow) {
		ctx.shadowColor = 'rgba(20, 2, 7, 0.75)';
		ctx.shadowBlur = size * 0.22;
		ctx.shadowOffsetY = size * 0.03;
	}
	if (p.stroke) {
		ctx.strokeStyle = p.stroke;
		ctx.lineWidth = p.line ?? size * 0.03;
		ctx.lineJoin = 'round';
		ctx.strokeText(text, 0, y);
	}
	if (p.fill) {
		ctx.fillStyle = p.fill;
		ctx.fillText(text, 0, y);
	}
	ctx.restore();
}

interface Placed {
	word: Word;
	x: number;
	y: number;
	w: number;
	size: number;
}

/** Breaks a phrase into centred lines no wider than `max`, shrinking a word that is too long on its own. */
function flow(ctx: Ctx, words: Word[], size: number, width: number, max: number, gap: number, spacing: number, apart = false) {
	const lines: Placed[][] = [];
	let used = 0;
	for (const word of words) {
		let s = size;
		let w = measure(ctx, word.text, s, weightOf(word), width);
		if (w > max) {
			s *= max / w;
			w = max;
		}
		const lead = word.join && !apart ? 0 : gap;
		if (!lines.length || used + lead + w > max) {
			lines.push([]);
			used = 0;
		} else used += lead;
		used += w;
		lines.at(-1)!.push({ word, x: 0, y: 0, w, size: s });
	}
	const lh = size * spacing * leading;
	lines.forEach((line, i) => {
		place(line, gap, (it) => it.word, (it) => it.w, apart).forEach(([it, x]) => {
			it.x = x;
			it.y = (i - (lines.length - 1) / 2) * lh;
		});
	});
	return { items: lines.flat(), h: lines.length * lh };
}

/** Centres one line of words around 0, in reading order for the language. */
function place<T>(line: T[], gap: number, word: (t: T) => Word, width: (t: T) => number, apart = false): [T, number][] {
	const lead = (t: T) => (word(t).join && !apart ? 0 : gap);
	let x = -line.reduce((n, t, i) => n + width(t) + (i ? lead(t) : 0), 0) / 2;
	return visualOrder(line, (t) => word(t).text, rtl).map((t, i) => {
		if (i) x += lead(t);
		const cx = x + width(t) / 2;
		x += width(t);
		return [t, cx];
	});
}

type Painter = (ctx: Ctx, phrase: Phrase, t: number, col: number, look: Look) => void;
type Measurer = (ctx: Ctx, phrase: Phrase, col: number, size: number) => number;

const stackLines = (words: Word[]) => {
	const target = Math.max(6, Math.ceil(words.reduce((n, w) => n + widthOf(w.text) + 1, 0) / Math.ceil(words.length / 2)));
	const lines: Word[][] = [];
	let chars = 0;
	for (const w of words) {
		if (!lines.length || (chars + widthOf(w.text) > target)) {
			lines.push([]);
			chars = 0;
		}
		lines.at(-1)!.push(w);
		chars += widthOf(w.text) + 1;
	}
	return lines;
};

/** Every line fills the column: first by stretching the letters, then by growing them. */
function stackLayout(ctx: Ctx, phrase: Phrase, col: number) {
	let h = 0;
	const lines = stackLines(phrase.words).map((words) => {
		const ref = col * 0.2;
		const at = (width: number) =>
			words.reduce((n, w, i) => n + measure(ctx, w.text, ref, 800, width) + (i && !w.join ? ref * 0.22 : 0), 0);
		const chars = words.reduce((n, w) => n + widthOf(w.text), 0);
		const width = clamp(150 - (chars - 4) * 7, 70, 150);
		const size = Math.min((ref * col) / at(width), col * 0.34);
		const line = { words, width, size, y: h + (size * 0.86 * leading) / 2 };
		h += size * 0.86 * leading;
		return line;
	});
	return { lines, h };
}

const heights: Record<StyleId, Measurer> = {
	marquee: (_c, _p, col, size) => col * 0.34 * size,
	stack: (ctx, p, col, size) => stackLayout(ctx, p, col * Math.min(size, 1.15)).h,
	matinee: (ctx, p, col, size) => flow(ctx, p.words, col * 0.088 * size, 100, col, col * 0.026 * size, 1.22).h,
	placard: (ctx, p, col, size) => flow(ctx, p.words, col * 0.105 * size, 100, col * (1 - 0.0525 * size), col * 0.075 * size, 1.5, true).h,
	echo: (ctx, p, col, size) => flow(ctx, p.words, col * 0.155 * size, 95, col, col * 0.045 * size, 1.05).h * 1.3
};

const painters: Record<StyleId, Painter> = {
	marquee(ctx, phrase, t, col, look) {
		for (const w of phrase.words) {
			const weight = weightOf(w);
			const tall = col * 0.34 * look.size;
			let size = tall;
			const natural = measure(ctx, w.text, size, weight, 100);
			let width = clamp((col / natural) * 100, 50, 150);
			const actual = measure(ctx, w.text, size, weight, width);
			if (actual > col) size *= col / actual;
			const open = spring((t - w.start) / 0.2);
			width = Math.max(50, lerp(50, width, open));
			// Growing the letters mid-word keeps long words alive after they land.
			const drift = 1 + 0.04 * clamp((t - w.start) / Math.max(0.2, phrase.end - w.start));
			put(ctx, w.text, 0, 0, size, weight, width, lerp(0.86, 1, open) * drift, { fill: look.accent, shadow: true });
		}
	},

	stack(ctx, phrase, t, col, look) {
		const inner = col * Math.min(look.size, 1.15);
		const { lines, h } = stackLayout(ctx, phrase, inner);
		for (const l of lines) {
			const width = (w: Word) => measure(ctx, w.text, l.size, 800, l.width);
			for (const [w, cx] of place(l.words, l.size * 0.22, (w) => w, width)) {
				if (t < w.start) continue;
				const open = spring((t - w.start) / 0.18);
				const active = t < w.end;
				put(ctx, w.text, cx, l.y - h / 2, l.size, 800, l.width, lerp(0.55, 1, open), {
					fill: active ? look.accent : LIGHT,
					alpha: easeOut((t - w.start) / 0.08),
					shadow: true
				});
			}
		}
	},

	matinee(ctx, phrase, t, col, look) {
		const size = col * 0.088 * look.size;
		const { items } = flow(ctx, phrase.words, size, 100, col, col * 0.026 * look.size, 1.22);
		const alpha = easeOut((t - phrase.start) / 0.12);
		for (const it of items) {
			const weight = weightOf(it.word);
			put(ctx, it.word.text, it.x, it.y, it.size, weight, 100, 1, { fill: LIGHT, stroke: DARK, line: size * 0.16, alpha });
			const done = clamp((t - it.word.start) / (it.word.end - it.word.start));
			if (done <= 0) continue;
			ctx.save();
			ctx.beginPath();
			const full = it.w + size * 0.1;
			ctx.rect(rtl ? it.x + full / 2 - full * done : it.x - full / 2, it.y - size, full * done, size * 2);
			ctx.clip();
			put(ctx, it.word.text, it.x, it.y, it.size, weight, 100, 1, { fill: look.accent, alpha });
			ctx.restore();
		}
	},

	placard(ctx, phrase, t, col, look) {
		const size = col * 0.105 * look.size;
		const { items } = flow(ctx, phrase.words, size, 100, col - size * 0.5, col * 0.075 * look.size, 1.5, true);
		items.forEach((it, i) => {
			if (t < it.word.start) return;
			const open = spring((t - it.word.start) / 0.22);
			const active = t < it.word.end;
			const tilt = (i % 2 ? 1 : -1) * 0.028;
			ctx.save();
			ctx.translate(it.x, it.y + (1 - open) * size * 0.7);
			ctx.rotate(tilt * (2 - open));
			ctx.globalAlpha = easeOut((t - it.word.start) / 0.08);
			ctx.fillStyle = active ? look.accent : LIGHT;
			const w = it.w + size * 0.44;
			const h = it.size * 1.22 * leading;
			ctx.fillRect(-w / 2, -h / 2, w, h);
			put(ctx, it.word.text, 0, 0, it.size, weightOf(it.word), 100, 1, { fill: DARK, alpha: ctx.globalAlpha });
			ctx.restore();
		});
	},

	echo(ctx, phrase, t, col, look) {
		const size = col * 0.155 * look.size;
		const { items } = flow(ctx, phrase.words, size, 95, col, col * 0.045 * look.size, 1.05);
		for (const it of items) {
			if (t < it.word.start) continue;
			const weight = weightOf(it.word);
			const since = t - it.word.start;
			// The outlines spread while the word is spoken, louder words further, then fold back in.
			const reach = easeOut(since / 0.16) * (1 - easeOut((t - it.word.end) / 0.25));
			for (let k = 3; k > 0 && reach > 0.01; k--) {
				const off = k * size * lerp(0.14, 0.26, it.word.loud) * reach;
				for (const dir of [-1, 1]) {
					put(ctx, it.word.text, it.x, it.y + dir * off, it.size, weight, 95, 1, {
						stroke: look.accent,
						line: size * 0.022,
						alpha: (1 - k * 0.24) * reach
					});
				}
			}
		}
		for (const it of items) {
			if (t < it.word.start) continue;
			const active = t < it.word.end;
			put(ctx, it.word.text, it.x, it.y, it.size, weightOf(it.word), 95, 1, {
				fill: active ? look.accent : LIGHT,
				alpha: easeOut((t - it.word.start) / 0.07),
				shadow: true
			});
		}
	}
};

/** Draws the captions for time `t` over whatever is already on a W×H canvas. */
export function drawCaptions(ctx: Ctx, W: number, H: number, phrases: Phrase[], t: number, look: Look) {
	const phrase = phraseAt(phrases, t);
	if (!phrase) return;
	family = fontFor(look.lang);
	rtl = isRtl(look.lang);
	leading = leadingFor(look.lang);
	const col = Math.min(W * 0.86, H * 0.8);
	const h = heights[look.style](ctx, phrase, col, look.size);
	const margin = H * 0.04 + h / 2;
	const y = margin * 2 > H ? H / 2 : clamp(look.y * H, margin, H - margin);
	ctx.save();
	ctx.translate(W / 2, y);
	painters[look.style](ctx, phrase, t, col, look);
	ctx.restore();
}
