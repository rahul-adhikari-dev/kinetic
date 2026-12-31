<script lang="ts">
	import { LANGUAGES, language, tagFor } from '#lib/langs.ts';

	interface Props {
		value: string;
		/** Offers "Detect it for me", reported as "auto". */
		auto?: boolean;
		disabled?: boolean;
		label?: string;
		onpick?: (code: string) => void;
	}
	let { value = $bindable(), auto = false, disabled = false, label = 'Language', onpick }: Props = $props();

	let dialog: HTMLDialogElement;
	let query = $state('');
	const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
	const found = $derived.by(() => {
		const q = plain(query.trim());
		return q ? LANGUAGES.filter((l) => plain(`${l.name} ${l.native} ${l.code}`).includes(q)) : LANGUAGES;
	});

	function pick(code: string) {
		value = code;
		dialog.close();
		onpick?.(code);
	}
</script>

<button
	type="button"
	class="btn btn-quiet"
	{disabled}
	aria-label="{label}: {value === 'auto' ? 'detected automatically' : language(value).name}"
	onclick={() => {
		query = '';
		dialog.showModal();
	}}
>
	{value === 'auto' ? 'Detect language' : language(value).name}
	<svg viewBox="0 0 12 8" class="w-3" aria-hidden="true"><path d="M1 1.5l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" /></svg>
</button>

<dialog
	bind:this={dialog}
	aria-label="Choose a language"
	class="bg-screen text-house m-auto h-[min(44rem,88dvh)] w-[min(46rem,94vw)] overflow-hidden rounded-3xl p-0 backdrop:bg-black/70"
	onclick={(e) => e.target === dialog && dialog.close()}
>
	<div class="flex h-full flex-col">
		<form
			class="flex items-center gap-3 p-5 pb-3"
			onsubmit={(e) => {
				e.preventDefault();
				if (found.length) pick(found[0].code);
			}}
		>
			<!-- svelte-ignore a11y_autofocus -->
			<input
				autofocus
				bind:value={query}
				type="search"
				placeholder="Search {LANGUAGES.length} languages and variants"
				aria-label="Search languages"
				class="font-display placeholder:text-house/60 min-w-0 flex-1 bg-transparent text-2xl font-bold outline-none"
			/>
			<button type="button" class="hover:bg-house/10 min-h-11 rounded-full px-4 font-semibold" onclick={() => dialog.close()}>Close</button>
		</form>
		<ul class="grid flex-1 auto-rows-min overflow-y-auto px-3 pb-5 sm:grid-cols-2">
			{#if auto && !query}
				<li class="sm:col-span-2">
					<button type="button" class="hover:bg-subtitle w-full rounded-xl px-3 py-3 text-left text-lg font-semibold" onclick={() => pick('auto')}>
						Detect it for me
					</button>
				</li>
			{/if}
			{#each found as l (l.code)}
				<li>
					<button
						type="button"
						aria-current={l.code === value}
						class="hover:bg-subtitle aria-[current=true]:bg-subtitle flex w-full items-baseline justify-between gap-3 rounded-xl px-3 py-2.5 text-left"
						onclick={() => pick(l.code)}
					>
						<span class="font-semibold">{l.name}</span>
						<span lang={tagFor(l.code)} class="text-house/75 shrink-0">{l.native}</span>
					</button>
				</li>
			{:else}
				<li class="px-3 py-4 sm:col-span-2">No language matches “{query}”. Try its English name.</li>
			{/each}
		</ul>
	</div>
</dialog>
