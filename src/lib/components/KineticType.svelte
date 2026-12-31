<script lang="ts">
	// Type that responds to sound and touch: each letter's width and weight is driven by nearby energy.
	import { fontFor, isRtl, loadFonts, tagFor } from '#lib/langs.ts';

	interface Props {
		lines: string[];
		lang?: string;
		/** Sound level 0–1. When set, the letters ripple with it; otherwise they follow the pointer. */
		level?: (() => number) | null;
		/** Room for the type, as a share of the screen height. */
		tall?: number;
	}
	let { lines, lang = 'en', level = null, tall = 0.62 }: Props = $props();

	const REST = 640;
	/** Leaves room for letters to widen when they move. */
	const MAX_REST = 118;
	// Connected and stacked scripts break if split into letters, so those move word by word.
	const SPLITTABLE = /^[\p{sc=Latin}\p{sc=Cyrillic}\p{sc=Greek}\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}\p{sc=Common}\p{sc=Inherited}]+$/u;
	const split = (word: string) => (SPLITTABLE.test(word) ? [...word] : [word]);

	let root: HTMLElement;
	let still = false;
	const pointer = { x: -9999, y: -9999, on: 0 };
	const trail: number[] = [];
	let letters: { el: HTMLElement; line: number; base: number; now: number; x: number; y: number }[][] = [];
	let introAt = 0;
	let raf = 0;

	const set = (el: HTMLElement, width: number, weight: number) =>
		(el.style.fontVariationSettings = `'wdth' ${width.toFixed(1)}, 'wght' ${weight.toFixed(0)}`);

	/** Stretches each line to the full width at a shared height, then remembers where letters sit. */
	function fit() {
		if (!root) return;
		const room = root.clientWidth;
		const rows = [...root.querySelectorAll<HTMLElement>('[data-line]')];
		const cap = Math.min((innerHeight * tall) / Math.max(rows.length, 2) / 0.92, room * 0.3);
		letters = rows.map((row, line) => {
			const els = [...row.querySelectorAll<HTMLElement>('[data-letter]')];
			row.style.fontSize = `${cap}px`;
			let width = 100;
			for (let k = 0; k < 4; k++) {
				els.forEach((el) => set(el, width, REST));
				const actual = row.getBoundingClientRect().width || 1;
				width = Math.max(50, Math.min(MAX_REST, width * ((room * 0.96) / actual)));
			}
			els.forEach((el) => set(el, width, REST));
			const actual = row.getBoundingClientRect().width;
			row.style.fontSize = `${cap * Math.min(1.22, (room * 0.96) / actual)}px`;
			const origin = root.getBoundingClientRect();
			return els.map((el) => {
				const r = el.getBoundingClientRect();
				return { el, line, base: width, now: 0, x: r.x + r.width / 2 - origin.x, y: r.y + r.height / 2 - origin.y };
			});
		});
	}

	function frame(time: number) {
		raf = 0;
		let busy = false;
		if (level) {
			trail.unshift(level());
			trail.length = Math.min(trail.length, 120);
			busy = true;
		}
		const reach = root.clientWidth * 0.13;
		for (const row of letters) {
			const target = row.map((l, i) => {
				if (still) return 0;
				// Sound enters at the end of the line, where the newest word is, and runs back through it.
				if (level) return trail[(row.length - 1 - i) * 2 + l.line * 3] ?? 0;
				const near = Math.exp(-(((l.x - pointer.x) / reach) ** 2) - ((l.y - pointer.y) / (reach * 1.1)) ** 2) * pointer.on;
				const t = (time - introAt) / 1000 - l.line * 0.28;
				const sweep = introAt && t < 2 ? Math.exp(-(((l.x / root.clientWidth - t * 1.1 + 0.1) / 0.14) ** 2)) : 0;
				if (introAt && t < 2) busy = true;
				return Math.max(near, sweep);
			});
			for (let i = 0; i < row.length; i++) {
				const l = row[i];
				const next = l.now + (target[i] - l.now) * (target[i] > l.now ? 0.4 : 0.14);
				if (Math.abs(next - l.now) > 0.002) busy = true;
				l.now = next;
			}
			// What one letter gains the others give up, so the line keeps its length.
			const mean = row.reduce((n, l) => n + l.now, 0) / row.length;
			for (const l of row) {
				const push = l.now - mean;
				set(l.el, Math.max(50, Math.min(150, l.base * (1 + push * 0.75))), Math.max(200, Math.min(900, REST + push * 420)));
			}
		}
		if (busy) wake();
	}
	const wake = () => (raf ||= requestAnimationFrame(frame));

	$effect(() => {
		void lines;
		let gone = false;
		fit();
		loadFonts(lang, lines.join(' ')).then(() => !gone && fit(), () => {});
		return () => (gone = true);
	});

	$effect(() => {
		if (level) wake();
		else trail.length = 0;
	});

	$effect(() => {
		const motion = matchMedia('(prefers-reduced-motion: reduce)');
		still = motion.matches;
		const sizes = new ResizeObserver(fit);
		sizes.observe(root);
		document.fonts.ready.then(() => {
			fit();
			if (!still) introAt = performance.now();
			wake();
		});
		return () => {
			sizes.disconnect();
			cancelAnimationFrame(raf);
			raf = 0;
		};
	});

	function move(e: PointerEvent) {
		const r = root.getBoundingClientRect();
		pointer.x = e.clientX - r.x;
		pointer.y = e.clientY - r.y;
		pointer.on = 1;
		wake();
	}
</script>

<svelte:window
	onpointermove={move}
	onscroll={() => {
		pointer.on = 0;
		wake();
	}}
/>

<div bind:this={root} class="w-full select-none" lang={tagFor(lang)} dir={isRtl(lang) ? 'rtl' : 'ltr'} style:font-family={fontFor(lang)}>
	{#each lines as line, i (i)}
		<span class="block leading-[0.92] whitespace-nowrap" aria-hidden="true">
			<span data-line class="inline-block">
				{#each line.split(' ') as word, w (w)}{#if w}<span class="inline-block w-[0.2em]"></span>{/if}{#each split(word) as ch, k (k)}<span
							data-letter
							class="inline-block">{ch}</span
						>{/each}{/each}
			</span>
		</span>
	{/each}
</div>
