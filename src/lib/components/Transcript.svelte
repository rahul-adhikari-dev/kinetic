<script lang="ts">
	import { tick } from 'svelte';
	import { phrasesFor, type StyleId } from '#lib/captions/draw.ts';
	import { showing, wordAt } from '#lib/captions/edit.ts';
	import { isRtl, tagFor } from '#lib/langs.ts';
	import type { Word } from '#lib/types.ts';

	interface Props {
		words: Word[];
		time: number;
		playing: boolean;
		style: StyleId;
		lang: string;
		onseek: (t: number) => void;
		onedit: (id: number, text: string) => void;
	}
	let { words, time, playing, style, lang, onseek, onedit }: Props = $props();

	let editing = $state<number | null>(null);
	let draft = $state('');
	let list: HTMLElement;
	const phrases = $derived(phrasesFor(words, style === 'marquee' ? 'stack' : style));
	const active = $derived(wordAt(words, time)?.id ?? null);

	$effect(() => {
		if (!playing || active === null) return;
		const el = list.querySelector<HTMLElement>(`[data-word="${active}"]`);
		if (!el) return;
		const a = el.getBoundingClientRect();
		const b = list.getBoundingClientRect();
		if (a.bottom > b.bottom - 60 || a.top < b.top) list.scrollTo({ top: list.scrollTop + a.top - b.top - 80, behavior: 'smooth' });
	});

	async function edit(w: Word) {
		editing = w.id;
		draft = w.text;
		await tick();
		const input = list.querySelector('input');
		input?.focus();
		input?.select();
	}
	async function save(w: Word, keepFocus = false) {
		if (editing !== w.id) return;
		editing = null;
		if (draft.trim() !== w.text) onedit(w.id, draft);
		if (keepFocus) {
			await tick();
			list.querySelector<HTMLElement>(`[data-word="${w.id}"]`)?.focus();
		}
	}
	function keys(e: KeyboardEvent, w: Word) {
		if (e.key === 'Enter' || e.key === 'F2') {
			e.preventDefault();
			e.stopPropagation();
			void edit(w);
		} else if (e.key === 'Backspace' || e.key === 'Delete') {
			e.preventDefault();
			onedit(w.id, '');
		}
	}
</script>

<div bind:this={list} lang={tagFor(lang)} dir={isRtl(lang) ? 'rtl' : 'ltr'} class="h-full overflow-y-auto pe-2">
	{#each phrases as p (p.words[0].id)}
		<p class="font-display flex flex-wrap items-baseline gap-y-1 text-[clamp(1.8rem,3.2vw,3.4rem)] leading-tight">
			{#each p.words as w (w.id)}
				{#if editing === w.id}
					<input
						bind:value={draft}
						size={Math.max(2, draft.length)}
						aria-label="Edit word"
						class="bg-screen text-house field-sizing-content rounded-md px-1 font-bold outline-none"
						onblur={() => save(w)}
						onkeydown={(e) => {
							e.stopPropagation();
							if (e.key === 'Enter' && !e.isComposing) void save(w, true);
							if (e.key === 'Escape') editing = null;
						}}
					/>
				{:else}
					<button
						type="button"
						data-word={w.id}
						class={['word rounded-md', !w.join && 'px-[0.14em]', { active: w.id === active, said: w.end <= time }]}
						aria-label="{w.text}. Enter to edit."
						onclick={(e) => (e.detail === 0 ? null : onseek(showing(w)))}
						ondblclick={() => edit(w)}
						onkeydown={(e) => keys(e, w)}
						onfocus={() => !playing && onseek(showing(w))}>{w.text}</button
					>
				{/if}
			{/each}
		</p>
	{/each}
</div>

<style>
	.word {
		font-weight: 600;
		font-stretch: 88%;
		color: var(--color-dim);
		transition: color 0.1s;
	}
	.word:hover:not(.active) {
		background: var(--color-velvet);
	}
	.said {
		color: var(--color-screen);
	}
	/* The width stays put so the lines don't reflow while playing. */
	.active {
		color: var(--color-house);
		background: var(--color-subtitle);
	}
</style>
