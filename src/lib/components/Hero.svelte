<script lang="ts">
	import { onDestroy } from 'svelte';
	import KineticType from './KineticType.svelte';
	import LanguagePicker from './LanguagePicker.svelte';
	import { widthOf } from '#lib/captions/group.ts';
	import { segment } from '#lib/captions/segment.ts';
	import { engine } from '#lib/engine/client.ts';
	import type { LiveEvent } from '#lib/engine/worker.ts';
	import { language, tagFor } from '#lib/langs.ts';
	import { openMic, type Mic } from '#lib/media/mic.ts';
	import type { RawWord } from '#lib/types.ts';

	let { lang = $bindable('en'), onchoose }: { lang?: string; onchoose: () => void } = $props();

	const HEADLINE = ['Captions', 'that move', 'when you speak'];
	const LINE_CHARS = 13;
	const LINES = 3;
	const MAX_BACKLOG = 100; // 10 s of audio kept while the language downloads

	let on = $state(false);
	let mic = $state.raw<Mic | null>(null);
	let status = $state<'idle' | 'opening' | 'loading' | 'listening'>('idle');
	let progress = $state(0);
	let problem = $state('');
	let settled = $state.raw<RawWord[]>([]);
	let open = $state.raw<RawWord[]>([]);
	let session: { push: (p: Float32Array<ArrayBuffer>) => void; stop: () => Promise<void> } | null = null;
	let run = 0;

	/** Fills three lines, then clears and starts again, so words never slide while being read. */
	const spoken = $derived.by(() => {
		const words = segment(
			[...settled, ...open].filter((w) => w.text.trim()),
			tagFor(lang)
		);
		const lines: string[] = [];
		for (const w of words) {
			const cur = lines.at(-1);
			const next = cur === undefined ? '' : cur + (w.join ? '' : ' ') + w.text;
			if (cur === undefined || widthOf(next) > LINE_CHARS) lines.push(w.text);
			else lines[lines.length - 1] = next;
		}
		return lines.slice(Math.floor(Math.max(0, lines.length - 1) / LINES) * LINES);
	});
	const lines = $derived(on && spoken.length ? spoken : on ? ['Say', 'something'] : HEADLINE);
	const level = $derived(mic ? () => mic!.level() : null);

	function hear(events: LiveEvent[]) {
		for (const e of events) {
			if (e.type === 'commit') {
				settled = [...settled, ...e.words].slice(-400);
				open = [];
			} else if (e.type === 'replace') settled = e.words;
			else if (e.type === 'partial') open = [...e.open, ...e.tail];
		}
	}

	async function start() {
		const mine = ++run;
		problem = '';
		settled = [];
		open = [];
		status = 'opening';
		const backlog: Float32Array<ArrayBuffer>[] = [];
		try {
			const m = await openMic((pcm) => {
				if (session) session.push(pcm);
				else {
					backlog.push(pcm);
					if (backlog.length > MAX_BACKLOG) backlog.shift();
				}
			});
			if (mine !== run) return m.stop();
			mic = m;
			on = true;
			status = 'loading';
			progress = 0;
			const s = await engine.live(lang, hear, (p) => mine === run && (progress = p));
			if (mine !== run) return void s.stop();
			for (const pcm of backlog) s.push(pcm);
			session = s;
			status = 'listening';
		} catch (e) {
			if (mine !== run) return;
			void stop();
			problem = e instanceof Error ? e.message : 'The microphone could not start. Try again.';
		}
	}

	async function stop() {
		run++;
		mic?.stop();
		mic = null;
		const s = session;
		session = null;
		status = 'idle';
		on = false;
		await s?.stop().catch(() => {});
	}

	/** Used by the language wall: listen in a language straight away. */
	export async function speakIn(code: string) {
		await stop();
		lang = code;
		await start();
	}

	onDestroy(() => void stop());
</script>

<section class="relative flex min-h-svh flex-col overflow-x-clip transition-colors duration-700 {on ? 'bg-pit' : 'bg-house'}">
	<div class="flex flex-1 flex-col justify-center px-[3vw] pt-24 pb-6 {on ? 'text-subtitle' : 'text-screen'} transition-colors duration-500">
		<h1 class="sr-only">Captions that move when you speak</h1>
		<KineticType {lines} lang={on && spoken.length ? lang : 'en'} {level} />
		<p class="sr-only" aria-live="polite">{on ? settled.map((w) => w.text).join(' ') : ''}</p>
	</div>

	<div class="grid items-end gap-8 px-[3vw] pb-10 lg:grid-cols-[minmax(0,34rem)_1fr]">
		{#if on}
			<p class="text-xl leading-snug" role="status">
				{#if status === 'loading' && progress < 1}
					Getting {language(lang).name}, {Math.round(progress * 100)}%. Keep talking, it will catch up.
				{:else if status === 'loading'}
					Starting {language(lang).name}…
				{:else}
					Listening in {language(lang).name}. Your voice stays on this computer.
				{/if}
			</p>
		{:else}
			<p class="text-xl leading-snug">
				Kinetic listens to your video and writes the captions, each word timed and moving. It’s free, and it all happens in this browser tab.
			</p>
		{/if}
		<div class="flex flex-wrap items-center gap-3 lg:justify-end">
			{#if on}
				<button type="button" class="btn btn-main" onclick={stop}>Stop listening</button>
			{:else}
				<LanguagePicker bind:value={lang} label="Language you will speak" disabled={status === 'opening'} />
				<button type="button" class="btn btn-quiet" onclick={start} disabled={status === 'opening'}>Speak to the page</button>
				<button type="button" class="btn btn-main" onclick={onchoose}>Choose a video</button>
			{/if}
			{#if problem}
				<p class="basis-full lg:text-right" role="alert">{problem}</p>
			{:else if !on}
				<p class="text-dim basis-full text-sm lg:text-right">Speaking downloads a language once, 30 to 40 MB.</p>
			{/if}
		</div>
	</div>
</section>
