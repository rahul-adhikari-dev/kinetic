<script lang="ts">
	import { goto } from '$app/navigation';
	import { asset, resolve } from '$app/paths';
	import Hero from '#lib/components/Hero.svelte';
	import Stage from '#lib/components/Stage.svelte';
	import StylePicker from '#lib/components/StylePicker.svelte';
	import Timeline from '#lib/components/Timeline.svelte';
	import { DEFAULT_LOOK, type Look } from '#lib/captions/draw.ts';
	import { DEMO, DEMO_FILE } from '#lib/demo.ts';
	import { handoff } from '#lib/handoff.ts';
	import { MAIN_LANGUAGES, fromBrowser, isRtl, tagFor } from '#lib/langs.ts';

	let lang = $state('en');
	let hero: Hero;
	let picker: HTMLInputElement;
	let dragging = $state(false);

	let look = $state<Look>({ ...DEFAULT_LOOK });
	let words = $state.raw(DEMO.words);
	let time = $state(4.9);
	let playing = $state(false);
	let muted = $state(true);
	let stage: Stage;
	let stageBox: HTMLElement;

	$effect(() => {
		lang = fromBrowser(navigator.languages);
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const watch = new IntersectionObserver(
			([e]) => (e.isIntersecting ? !calm && stage.play() : stage.pause()),
			{ threshold: 0.4 }
		);
		watch.observe(stageBox);
		return () => watch.disconnect();
	});

	function open(file: File | undefined | null) {
		if (!file) return;
		handoff.file = file;
		void goto(resolve('/studio'));
	}
	function openSample() {
		handoff.sample = true;
		void goto(resolve('/studio'));
	}
	function speakIn(code: string) {
		scrollTo({ top: 0 });
		void hero.speakIn(code);
	}
</script>

<svelte:head>
	<title>Kinetic: captions that move when you speak</title>
	<meta name="description" content="Free, open source animated captions for video, in 73 languages. Runs entirely in your browser." />
</svelte:head>

<svelte:window
	ondragover={(e) => {
		if (!e.dataTransfer?.types.includes('Files')) return;
		e.preventDefault();
		dragging = true;
	}}
	ondragleave={(e) => !e.relatedTarget && (dragging = false)}
	ondrop={(e) => {
		e.preventDefault();
		dragging = false;
		open(e.dataTransfer?.files[0]);
	}}
/>

<input bind:this={picker} type="file" accept="video/*" class="hidden" onchange={() => open(picker.files?.[0])} />

{#if dragging}
	<div class="bg-subtitle text-house font-display pointer-events-none fixed inset-0 z-50 grid place-items-center text-[clamp(3rem,11vw,11rem)] leading-none font-extrabold">
		Drop it here
	</div>
{/if}

<header class="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-[3vw] py-5">
	<a href={resolve('/')} class="font-display text-2xl font-extrabold">Kinetic</a>
	<a href={resolve('/studio')} class="font-display flex min-h-11 items-center font-bold underline decoration-2 underline-offset-4">Open the studio</a>
</header>

<main>
	<Hero bind:this={hero} bind:lang onchoose={() => picker.click()} />

	<section class="bg-curtain px-[3vw] py-24">
		<div class="grid gap-12 lg:grid-cols-[1fr_minmax(0,24rem)] lg:items-center lg:gap-[4vw]">
			<div>
				<h2 class="mb-10 max-w-[18ch] text-3xl sm:text-4xl">Choose how the words land</h2>
				<StylePicker bind:value={look.style} big />
			</div>
			<div bind:this={stageBox} class="mx-auto w-full max-w-96">
				<Stage bind:this={stage} src={asset(DEMO_FILE)} {words} bind:look bind:time bind:playing bind:muted loop label="Kennedy at Rice University" />
				<div class="mt-4 flex flex-wrap items-center justify-between gap-2">
					<button type="button" class="btn btn-quiet" onclick={() => stage.toggle()}>{playing ? 'Pause' : 'Play'}</button>
					<button type="button" class="btn btn-quiet" onclick={() => (muted = !muted)}>{muted ? 'Sound on' : 'Mute'}</button>
					<button type="button" class="btn btn-main" onclick={openSample}>Edit this clip</button>
				</div>
			</div>
		</div>
		<p class="mt-16 mb-4 max-w-[60ch] text-lg">
			This is President Kennedy at Rice University in 1962, captioned by Kinetic. Drag a word, or either of its edges, and watch the caption follow.
		</p>
		<Timeline bind:words duration={DEMO.duration} wave={DEMO.wave} {time} {playing} onseek={(t) => stage.seek(t)} />
	</section>

	<section class="px-[3vw] py-24">
		<h2 class="max-w-[16ch] text-4xl sm:text-6xl">It understands 73 languages</h2>
		<p class="mt-5 mb-12 max-w-[56ch] text-lg">Pick yours and talk to this page. In the studio, Kinetic works out the language by itself.</p>
		<ul class="font-display flex flex-wrap gap-x-[0.7em] gap-y-1 text-[clamp(1.4rem,3vw,2.6rem)] leading-tight">
			{#each MAIN_LANGUAGES as l (l.code)}
				<li>
					<button type="button" class="tongue" lang={tagFor(l.code)} dir={isRtl(l.code) ? 'rtl' : 'ltr'} aria-label="Speak {l.name} to the page" title={l.name} onclick={() => speakIn(l.code)}>
						{l.native}
					</button>
				</li>
			{/each}
		</ul>
	</section>

	<section class="bg-subtitle text-house px-[3vw] py-24">
		<h2 class="max-w-[14ch] text-5xl sm:text-7xl lg:text-8xl">Your video stays with you</h2>
		<div class="mt-12 grid gap-x-16 gap-y-8 text-xl leading-relaxed lg:grid-cols-2">
			<p class="max-w-[52ch]">
				There is no account and nothing to upload to. Each language downloads once, 30 to 40 MB, and runs on your computer. After that you can switch off
				the Wi‑Fi and keep working.
			</p>
			<p class="max-w-[52ch]">
				It works best in Chrome on a computer, with videos up to three minutes. The speech model is small, so expect to fix a name or a mumbled word. Double-click
				any word to change it.
			</p>
		</div>
		<button type="button" class="btn bg-house text-screen mt-12" onclick={() => picker.click()}>Choose a video</button>
	</section>
</main>

<footer class="flex flex-wrap items-baseline justify-between gap-6 px-[3vw] py-12">
	<p class="text-dim max-w-[62ch]">
		Kinetic is <a class="text-screen underline underline-offset-4" href="https://github.com/rahul-adhikari-dev/kinetic">open source</a> under Apache 2.0. Speech recognition is
		<a class="text-screen underline underline-offset-4" href="https://github.com/dkaraush/tinyasr">TinyASR, released by Telegram</a>. The Kennedy footage is
		from <a class="text-screen underline underline-offset-4" href="https://images.nasa.gov/details/jsc2019m000363_We_Chose_The_Inspiration_of_Apollo_mp4_1_720">NASA</a>.
		Neither is affiliated with this project.
	</p>
	<a class="font-bold underline underline-offset-4" href="https://www.instagram.com/rahulbuilds.ai/">Made by rahulbuilds.ai</a>
</footer>

<style>
	.tongue {
		min-height: 2.75rem;
		font-weight: 600;
		font-stretch: 85%;
		color: var(--color-dim);
		transition:
			font-stretch 0.3s var(--ease-land),
			color 0.15s;
	}
	.tongue:hover,
	.tongue:focus-visible {
		color: var(--color-subtitle);
		font-stretch: 110%;
	}
</style>
