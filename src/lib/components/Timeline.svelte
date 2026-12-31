<script lang="ts">
	import { retime, showing } from '#lib/captions/edit.ts';
	import { isRtl } from '#lib/langs.ts';
	import type { Word } from '#lib/types.ts';

	interface Props {
		words: Word[];
		duration: number;
		/** Loudness 0–1, evenly spaced across the clip. */
		wave: ArrayLike<number>;
		time: number;
		playing?: boolean;
		lang?: string;
		onseek: (t: number) => void;
		/** Called once, before the first change of a drag or key press, so it can be undone. */
		onbegin?: () => void;
	}
	let { words = $bindable(), duration, wave, time, playing = false, lang = 'en', onseek, onbegin }: Props = $props();

	const MIN_PX = 130;
	let scroller: HTMLElement;
	let canvas: HTMLCanvasElement;
	let view = $state(800);
	let left = $state(0);
	const px = $derived(Math.max(MIN_PX, duration ? view / duration : MIN_PX));
	const shown = $derived(words.filter((w) => w.end * px > left - 200 && w.start * px < left + view + 200));

	$effect(() => {
		const dpr = Math.min(devicePixelRatio, 2);
		const h = canvas.clientHeight;
		canvas.width = view * dpr;
		canvas.height = h * dpr;
		const ctx = canvas.getContext('2d')!;
		ctx.scale(dpr, dpr);
		const step = 5;
		for (let x = -(left % step); x < view; x += step) {
			const t = (x + left) / px;
			if (t < 0 || t > duration) continue;
			const v = wave[Math.min(wave.length - 1, Math.floor((t / duration) * wave.length))] ?? 0;
			const bar = Math.max(2, v * h * 0.95);
			ctx.fillStyle = t <= time ? '#ffe14d' : '#dcaab4';
			ctx.fillRect(x, (h - bar) / 2, 3, bar);
		}
	});

	// Follow the playhead a page at a time, which is calmer than constant scrolling.
	$effect(() => {
		const x = time * px;
		if (playing && scroller && (x > scroller.scrollLeft + view * 0.92 || x < scroller.scrollLeft)) {
			scroller.scrollLeft = x - view * 0.08;
		}
	});

	const at = (e: PointerEvent) => (e.clientX - scroller.getBoundingClientRect().left + scroller.scrollLeft) / px;

	let grab: { id: number; edge: 'start' | 'end' | 'both'; offset: number; x: number; moved: boolean } | null = $state(null);

	function down(e: PointerEvent, w: Word) {
		const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
		const grip = Math.min(12, r.width / 3);
		const edge = e.clientX - r.left < grip ? 'start' : r.right - e.clientX < grip ? 'end' : 'both';
		grab = { id: w.id, edge, offset: at(e) - (edge === 'end' ? w.end : w.start), x: e.clientX, moved: false };
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
	}
	function move(e: PointerEvent) {
		if (!grab) return;
		if (!grab.moved) {
			if (Math.abs(e.clientX - grab.x) < 3) return;
			grab.moved = true;
			onbegin?.();
		}
		words = retime(words, grab.id, grab.edge, at(e) - grab.offset, duration);
	}
	function up(w: Word) {
		if (grab && !grab.moved) onseek(showing(w));
		grab = null;
	}
	function nudge(e: KeyboardEvent, w: Word) {
		const dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
		if (!dir || e.metaKey || e.ctrlKey) return;
		e.preventDefault();
		e.stopPropagation();
		onbegin?.();
		const edge = e.shiftKey ? 'end' : e.altKey ? 'start' : 'both';
		words = retime(words, w.id, edge, (edge === 'end' ? w.end : w.start) + dir * 0.05, duration);
	}

	let scrub = false;
</script>

<div
	bind:this={scroller}
	bind:clientWidth={view}
	onscroll={() => (left = scroller.scrollLeft)}
	class="relative w-full overflow-x-auto overflow-y-hidden"
	role="group"
	aria-label="Word timing"
>
	<div class="relative h-32" style:width="{Math.max(view, duration * px)}px">
		<div
			class="absolute inset-x-0 top-0 h-16 cursor-pointer touch-pan-x"
			role="presentation"
			onpointerdown={(e) => {
				scrub = true;
				e.currentTarget.setPointerCapture(e.pointerId);
				onseek(at(e));
			}}
			onpointermove={(e) => scrub && onseek(at(e))}
			onpointerup={() => (scrub = false)}
			onpointercancel={() => (scrub = false)}
		>
			<canvas bind:this={canvas} class="sticky left-0 h-16" style:width="{view}px"></canvas>
		</div>
		{#each shown as w (w.id)}
			<button
				type="button"
				dir={isRtl(lang) ? 'rtl' : 'ltr'}
				class="absolute top-18 h-12 touch-none overflow-hidden rounded-md px-2 text-sm font-semibold whitespace-nowrap
					{time >= w.start && time < w.end ? 'bg-subtitle text-house' : 'bg-screen text-house'} {grab?.id === w.id ? 'z-10' : ''}"
				style:left="{w.start * px}px"
				style:width="{Math.max(6, (w.end - w.start) * px - 2)}px"
				style:padding-inline={(w.end - w.start) * px < 28 ? '0' : undefined}
				aria-label="{w.text}, {w.start.toFixed(2)} to {w.end.toFixed(2)} seconds. Arrow keys move it; Shift or Alt moves one edge."
				onpointerdown={(e) => down(e, w)}
				onpointermove={move}
				onpointerup={() => up(w)}
				onpointercancel={() => (grab = null)}
				onkeydown={(e) => nudge(e, w)}
				onclick={(e) => e.detail === 0 && onseek(showing(w))}
			>
				{w.text}
				<span class="grip left-0"></span><span class="grip right-0"></span>
			</button>
		{/each}
		<div class="bg-subtitle pointer-events-none absolute inset-y-0 w-0.5" style:transform="translateX({time * px}px)"></div>
	</div>
</div>

<style>
	button {
		cursor: grab;
	}
	button:active {
		cursor: grabbing;
	}
	.grip {
		position: absolute;
		inset-block: 0;
		width: min(12px, 33%);
		cursor: ew-resize;
	}
	.grip::after {
		content: '';
		position: absolute;
		inset-block: 30%;
		width: 2px;
		background: currentColor;
		opacity: 0;
	}
	.grip:first-of-type::after {
		left: 3px;
	}
	.grip:last-of-type::after {
		right: 3px;
	}
	button:hover .grip::after,
	button:focus-visible .grip::after {
		opacity: 0.6;
	}
</style>
