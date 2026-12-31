<script lang="ts">
	import { beforeNavigate } from '$app/navigation';
	import { asset, resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import LanguagePicker from '#lib/components/LanguagePicker.svelte';
	import Stage from '#lib/components/Stage.svelte';
	import StylePicker from '#lib/components/StylePicker.svelte';
	import Timeline from '#lib/components/Timeline.svelte';
	import Transcript from '#lib/components/Transcript.svelte';
	import { ACCENTS, DEFAULT_LOOK, phrasesFor, type Look } from '#lib/captions/draw.ts';
	import { retext, showing, wordAt } from '#lib/captions/edit.ts';
	import { toSrt } from '#lib/captions/srt.ts';
	import { DEMO, DEMO_FILE } from '#lib/demo.ts';
	import { engine } from '#lib/engine/client.ts';
	import { handoff } from '#lib/handoff.ts';
	import { language } from '#lib/langs.ts';
	import { peaks, readClip, toWords } from '#lib/media/audio.ts';
	import { exportVideo, type ExportJob } from '#lib/media/export.ts';
	import type { Word } from '#lib/types.ts';

	type Phase = 'empty' | 'reading' | 'detecting' | 'downloading' | 'listening' | 'ready' | 'failed';
	const ACCENT_NAMES = ['Yellow', 'Pink', 'Sky', 'Orange', 'White'];
	const MAX_UNDO = 100;

	let phase = $state<Phase>('empty');
	let progress = $state(0);
	let problem = $state('');
	let choice = $state('auto');
	let file = $state.raw<File | null>(null);
	let url = $state('');
	let pcm: Float32Array<ArrayBuffer> | null = null;
	let duration = $state(0);
	let wave = $state.raw<Float32Array | number[]>([]);
	let words = $state.raw<Word[]>([]);
	let past = $state.raw<Word[][]>([]);
	let future = $state.raw<Word[][]>([]);
	let look = $state<Look>({ ...DEFAULT_LOOK });
	let time = $state(0);
	let playing = $state(false);
	let dragging = $state(false);
	let stage = $state<Stage>();
	let picker: HTMLInputElement;
	let job = 0;

	let saving = $state.raw<ExportJob | null>(null);
	let saved = $state(0);
	let note = $state('');

	const busy = $derived(phase !== 'empty' && phase !== 'ready' && phase !== 'failed');
	const statusText = $derived(
		{
			empty: '',
			ready: '',
			failed: '',
			reading: 'Opening the video',
			detecting: 'Working out the language',
			downloading: `Getting ${language(look.lang).name}, ${Math.round(progress * 100)}%`,
			listening: `Listening in ${language(look.lang).name}, ${Math.round(progress * 100)}%`
		}[phase]
	);

	async function open(f: File | null | undefined) {
		if (!f || saving) return;
		const mine = ++job;
		stage?.pause();
		if (url) URL.revokeObjectURL(url);
		file = f;
		url = '';
		pcm = null;
		words = [];
		past = [];
		future = [];
		time = 0;
		problem = note = '';
		phase = 'reading';
		try {
			const clip = await readClip(f);
			if (mine !== job) return;
			pcm = clip.pcm;
			duration = clip.info.duration;
			wave = peaks(pcm, Math.ceil(duration * 100));
			url = URL.createObjectURL(f);
			await transcribe();
		} catch (e) {
			if (mine === job) fail(e, 'This video could not be opened. Try saving it as an MP4 first.');
		}
	}

	async function transcribe() {
		if (!pcm) return;
		const mine = ++job;
		problem = '';
		try {
			let lang = choice;
			if (lang === 'auto') {
				phase = 'detecting';
				const found = await engine.detect(pcm);
				if (mine !== job) return;
				if (!found) throw new Error('No speech was heard in this video. If there is some, choose its language and try again.');
				lang = found;
			}
			look.lang = lang;
			progress = 0;
			phase = 'downloading';
			const raw = await engine.transcribe(pcm, lang, {
				download: (p) => {
					if (mine !== job) return;
					progress = p;
					if (p === 1) {
						phase = 'listening';
						progress = 0;
					}
				},
				progress: (p) => mine === job && (progress = p)
			});
			if (mine !== job) return;
			const next = toWords(raw, pcm, lang);
			if (!next.length) throw new Error(`No ${language(lang).name} speech was heard. Choose another language to try again.`);
			if (words.length) remember();
			words = next;
			phase = 'ready';
		} catch (e) {
			if (mine === job) fail(e, 'The speech engine stopped. Try again.');
		}
	}

	function fail(e: unknown, fallback: string) {
		problem = e instanceof Error && e.message ? e.message : fallback;
		phase = words.length ? 'ready' : 'failed';
	}

	async function openSample() {
		try {
			const res = await fetch(asset(DEMO_FILE));
			if (!res.ok) throw new Error();
			const f = new File([await res.blob()], 'kennedy-rice-1962.mp4', { type: 'video/mp4' });
			job++;
			file = f;
			if (url) URL.revokeObjectURL(url);
			url = URL.createObjectURL(f);
			duration = DEMO.duration;
			wave = DEMO.wave;
			words = DEMO.words;
			past = future = [];
			look.lang = 'en';
			phase = 'ready';
			pcm = null;
			const clip = await readClip(f);
			if (file === f) pcm = clip.pcm;
		} catch {
			problem = 'The sample clip could not be loaded. Check your connection and try again.';
			phase = 'failed';
		}
	}

	function remember() {
		past = [...past, words].slice(-MAX_UNDO);
		future = [];
	}
	function undo() {
		if (!past.length) return;
		future = [words, ...future];
		words = past[past.length - 1];
		past = past.slice(0, -1);
	}
	function redo() {
		if (!future.length) return;
		past = [...past, words];
		words = future[0];
		future = future.slice(1);
	}

	function download(blob: Blob, ext: string) {
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		a.download = `${(file?.name ?? 'video').replace(/\.[^.]+$/, '')}-captions.${ext}`;
		a.click();
		setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
	}

	async function save() {
		if (!file || saving) return;
		stage?.pause();
		note = problem = '';
		saved = 0;
		const j = exportVideo(file, words, $state.snapshot(look), (p) => (saved = p));
		saving = j;
		try {
			const blob = await j.done;
			if (blob) {
				download(blob, 'mp4');
				note = `Video saved, ${(blob.size / 1e6).toFixed(1)} MB. Look in your downloads.`;
			}
		} catch (e) {
			problem = e instanceof Error && e.message ? e.message : 'The video could not be saved. Try again.';
		} finally {
			saving = null;
		}
	}

	function step(dir: 1 | -1) {
		const from = wordAt(words, time)?.start ?? time;
		const next = dir > 0 ? words.find((w) => w.start > from) : words.findLast((w) => w.start < from);
		if (next) stage?.seek(showing(next));
	}

	function keys(e: KeyboardEvent) {
		const el = e.target as HTMLElement;
		if (phase !== 'ready' || el.closest('dialog, input:not([type=radio]), select')) return;
		if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
			e.preventDefault();
			(e.shiftKey ? redo : undo)();
		} else if (e.metaKey || e.ctrlKey || e.altKey) return;
		else if (e.key === ' ' && (!el.closest('button, a, input') || el.dataset.word)) {
			e.preventDefault();
			stage?.toggle();
		} else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !el.closest('input')) {
			e.preventDefault();
			step(e.key === 'ArrowRight' ? 1 : -1);
		}
	}

	onMount(() => {
		const { file: f, sample } = handoff;
		handoff.file = null;
		handoff.sample = false;
		if (f) void open(f);
		else if (sample) void openSample();
		return () => {
			job++;
			saving?.cancel();
			if (url) URL.revokeObjectURL(url);
		};
	});

	const unsaved = $derived(past.length > 0 && !note);
	beforeNavigate((nav) => {
		// Full page exits are covered by beforeunload below.
		if (nav.willUnload || !(unsaved || saving)) return;
		if (!confirm('Leave the studio? Your edits to this video will be lost.')) nav.cancel();
	});
</script>

<svelte:head><title>Kinetic studio</title></svelte:head>

<svelte:window
	onkeydown={keys}
	onbeforeunload={(e) => (unsaved || saving) && e.preventDefault()}
	ondragover={(e) => {
		if (!e.dataTransfer?.types.includes('Files')) return;
		e.preventDefault();
		dragging = true;
	}}
	ondragleave={(e) => !e.relatedTarget && (dragging = false)}
	ondrop={(e) => {
		e.preventDefault();
		dragging = false;
		void open(e.dataTransfer?.files[0]);
	}}
/>

<input
	bind:this={picker}
	type="file"
	accept="video/*"
	class="hidden"
	onchange={() => {
		void open(picker.files?.[0]);
		picker.value = '';
	}}
/>

<div class="flex min-h-svh flex-col lg:h-svh">
	<header class="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3">
		<a href={resolve('/')} class="font-display text-2xl font-extrabold">Kinetic</a>
		<h1 class="sr-only">Caption studio</h1>
		{#if url}
			<p class="text-dim max-w-60 truncate">{file?.name}</p>
			<div class="ml-auto flex flex-wrap items-center gap-2">
				<button type="button" class="btn btn-quiet" onclick={() => picker.click()} disabled={!!saving}>Change video</button>
				{#if phase === 'ready'}
					<button type="button" class="btn btn-quiet" onclick={() => download(new Blob([toSrt(phrasesFor(words, 'matinee'))], { type: 'text/plain' }), 'srt')}>
						Save subtitles
					</button>
					{#if saving}
						<button type="button" class="btn btn-main relative overflow-hidden tabular-nums" onclick={() => saving?.cancel()}>
							Saving {Math.round(saved * 100)}%, cancel
						</button>
					{:else}
						<button type="button" class="btn btn-main" onclick={save} disabled={!words.length}>Save video</button>
					{/if}
				{/if}
			</div>
		{/if}
	</header>

	{#if problem || note}
		<p role={problem ? 'alert' : 'status'} class="bg-subtitle text-house px-5 py-3 font-semibold">{problem || note}</p>
	{/if}

	{#if !url}
		<main class="flex flex-1 flex-col p-5 pt-0">
			<button
				type="button"
				class="font-display flex flex-1 flex-col items-center justify-center gap-6 rounded-3xl px-6 py-16 text-center transition-colors
					{dragging ? 'bg-subtitle text-house' : 'bg-curtain hover:bg-velvet'}"
				onclick={() => picker.click()}
				disabled={busy}
			>
				<span class="text-[clamp(2.6rem,9vw,9rem)] leading-[0.9] font-extrabold">
					{busy ? 'Opening…' : dragging ? 'Let go' : 'Drop a video'}
				</span>
				<span class="font-body text-xl">Or click to choose one. Up to three minutes, with someone speaking.</span>
			</button>
			<div class="flex flex-wrap items-center gap-3 pt-5">
				<LanguagePicker bind:value={choice} auto label="Language in the video" />
				<button type="button" class="btn btn-quiet" onclick={openSample} disabled={busy}>Try the Kennedy clip</button>
			</div>
		</main>
	{:else}
		<main class="grid min-h-0 flex-1 gap-6 px-5 pb-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,44%)]">
			<section class="flex min-h-72 flex-col gap-4 lg:min-h-0" aria-label="Words">
				<div class="flex flex-wrap items-center gap-3">
					<LanguagePicker bind:value={() => (busy ? choice : look.lang), (v) => (choice = v)} auto label="Language in the video" disabled={busy || !!saving} onpick={() => void transcribe()} />
					{#if phase === 'ready'}
						<button type="button" class="btn btn-quiet" onclick={undo} disabled={!past.length}>Undo</button>
						<button type="button" class="btn btn-quiet" onclick={redo} disabled={!future.length}>Redo</button>
						<p class="text-dim text-sm">Double-click a word to fix it.</p>
					{/if}
				</div>
				<div class="min-h-0 flex-1 max-lg:max-h-96">
					{#if busy}
						<div class="flex h-full flex-col justify-center gap-6">
							<p role="status" class="font-display text-[clamp(2rem,4.4vw,4.4rem)] leading-none font-extrabold text-balance">{statusText}</p>
							<progress class="h-2 w-full max-w-md" value={phase === 'downloading' || phase === 'listening' ? progress : undefined} aria-label={statusText}></progress>
							{#if phase === 'downloading'}<p class="text-dim">This happens once for each language.</p>{/if}
						</div>
					{:else if words.length}
						<Transcript
							{words}
							{time}
							{playing}
							style={look.style}
							lang={look.lang}
							onseek={(t) => stage?.seek(t)}
							onedit={(id, text) => {
								remember();
								words = retext(words, id, text);
							}}
						/>
					{:else if phase === 'failed'}
						<button type="button" class="btn btn-main" onclick={() => void transcribe()}>Try again</button>
					{:else}
						<p class="text-lg">Every word has been removed. Undo to bring them back.</p>
					{/if}
				</div>
			</section>

			<section class="flex min-h-0 flex-col gap-4" aria-label="Video">
				<div class="@container-size flex min-h-0 flex-1 items-center justify-center max-lg:h-[60svh] max-lg:flex-none">
					<Stage bind:this={stage} src={url} {words} bind:look bind:time bind:playing label={file?.name} contain />
				</div>
				<div class="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
					<button type="button" class="btn btn-quiet w-28" onclick={() => stage?.toggle()}>{playing ? 'Pause' : 'Play'}</button>
					<StylePicker bind:value={look.style} />
					<fieldset class="flex items-center gap-1">
						<legend class="sr-only">Highlight colour</legend>
						{#each ACCENTS as c, i (c)}
							<label class="grid size-9 cursor-pointer place-items-center">
								<input type="radio" name="accent" value={c} bind:group={look.accent} class="peer sr-only" aria-label={ACCENT_NAMES[i]} />
								<span class="peer-checked:ring-screen peer-focus-visible:outline-subtitle size-6 rounded-full ring-offset-house ring-offset-3 peer-checked:ring-2 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-6" style:background={c}></span>
							</label>
						{/each}
					</fieldset>
					<label class="flex items-center gap-3">
						Size
						<input type="range" min="0.6" max="1.4" step="0.05" bind:value={look.size} class="w-32" />
					</label>
				</div>
			</section>
		</main>
		<footer class="bg-velvet px-5 pt-3 pb-1">
			<Timeline bind:words {duration} {wave} {time} {playing} lang={look.lang} onseek={(t) => stage?.seek(t)} onbegin={remember} />
		</footer>
	{/if}
</div>

<style>
	progress {
		appearance: none;
		border-radius: 99px;
		overflow: hidden;
		background: var(--color-velvet);
	}
	progress::-webkit-progress-bar {
		background: var(--color-velvet);
	}
	progress::-webkit-progress-value {
		background: var(--color-subtitle);
	}
	progress::-moz-progress-bar {
		background: var(--color-subtitle);
	}
</style>
