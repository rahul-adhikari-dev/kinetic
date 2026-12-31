<script lang="ts">
	import { drawCaptions, phrasesFor, type Look } from '#lib/captions/draw.ts';
	import { loadFonts } from '#lib/langs.ts';
	import type { Word } from '#lib/types.ts';

	interface Props {
		src: string;
		words: Word[];
		look: Look;
		time?: number;
		playing?: boolean;
		muted?: boolean;
		loop?: boolean;
		label?: string;
		/** Grow to the largest size that fits the parent's width and height, instead of just its width. */
		contain?: boolean;
	}
	let {
		src,
		words,
		look = $bindable(),
		time = $bindable(0),
		playing = $bindable(false),
		muted = $bindable(false),
		loop = false,
		label = 'Your video',
		contain = false
	}: Props = $props();

	const MAX_EDGE = 1280;
	let video: HTMLVideoElement;
	let canvas: HTMLCanvasElement;
	let box: HTMLElement;
	let size = $state({ w: 720, h: 1280 });
	let fontsReady = $state(0);
	const phrases = $derived(phrasesFor(words, look.style));
	const text = $derived(words.map((w) => w.text).join(' '));

	export function seek(t: number) {
		video.currentTime = Math.max(0, Math.min(video.duration || 0, t));
		time = video.currentTime;
	}
	export function toggle() {
		if (video.paused) void video.play().catch(() => {});
		else video.pause();
	}
	export function play() {
		void video.play().catch(() => {});
	}
	export function pause() {
		video.pause();
	}

	$effect(() => {
		let gone = false;
		loadFonts(look.lang, text).then(() => !gone && fontsReady++, () => {});
		return () => (gone = true);
	});

	$effect(() => {
		void fontsReady;
		const ctx = canvas.getContext('2d')!;
		ctx.clearRect(0, 0, size.w, size.h);
		drawCaptions(ctx, size.w, size.h, phrases, time, look);
	});

	$effect(() => {
		if (!playing) return;
		let id = requestAnimationFrame(function tick() {
			time = video.currentTime;
			id = requestAnimationFrame(tick);
		});
		return () => cancelAnimationFrame(id);
	});

	function measure() {
		const k = Math.min(1, MAX_EDGE / Math.max(video.videoWidth, video.videoHeight));
		size = { w: Math.round(video.videoWidth * k), h: Math.round(video.videoHeight * k) };
		if (time > 0) video.currentTime = time;
	}

	let press: { y: number; from: number; moved: boolean } | null = null;
	function down(e: PointerEvent) {
		press = { y: e.clientY, from: look.y, moved: false };
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
	}
	function drag(e: PointerEvent) {
		if (!press) return;
		const dy = e.clientY - press.y;
		if (!press.moved && Math.abs(dy) < 6) return;
		press.moved = true;
		look.y = Math.max(0.05, Math.min(0.95, press.from + dy / box.clientHeight));
	}
	function up() {
		if (press && !press.moved) toggle();
		press = null;
	}
</script>

<div
	bind:this={box}
	class="relative w-full overflow-hidden rounded-2xl bg-black"
	style:aspect-ratio="{size.w} / {size.h}"
	style:width={contain ? `min(100cqw, 100cqh * ${size.w / size.h})` : undefined}
>
	<!-- svelte-ignore a11y_media_has_caption (the captions are drawn on the canvas above it) -->
	<video
		bind:this={video}
		bind:muted
		{src}
		{loop}
		playsinline
		preload="auto"
		class="absolute inset-0 size-full"
		onloadedmetadata={measure}
		onplay={() => (playing = true)}
		onpause={() => ((playing = false), (time = video.currentTime))}
		onseeked={() => !playing && (time = video.currentTime)}
	></video>
	<canvas bind:this={canvas} width={size.w} height={size.h} class="pointer-events-none absolute inset-0 size-full"></canvas>
	<button
		type="button"
		class="absolute inset-0 size-full touch-none -outline-offset-4"
		aria-label="{playing ? 'Pause' : 'Play'} {label}. Drag up or down to move the captions."
		onpointerdown={down}
		onpointermove={drag}
		onpointerup={up}
		onpointercancel={() => (press = null)}
		onclick={(e) => e.detail === 0 && toggle()}
	>
		{#if !playing && time === 0}
			<span class="bg-subtitle text-house absolute top-1/2 left-1/2 grid size-18 -translate-1/2 place-items-center rounded-full">
				<svg viewBox="0 0 24 24" class="ml-1 w-8" aria-hidden="true"><path d="M6 3.5v17l14-8.5z" fill="currentColor" /></svg>
			</span>
		{/if}
	</button>
</div>
