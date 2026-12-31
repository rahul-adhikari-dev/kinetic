<script lang="ts">
	import { STYLES, type StyleId } from '#lib/captions/draw.ts';

	let { value = $bindable(), big = false }: { value: StyleId; big?: boolean } = $props();
	const uid = $props.id();
</script>

<fieldset class={big ? 'grid' : 'flex flex-wrap gap-x-5 gap-y-1'}>
	<legend class="sr-only">Caption style</legend>
	{#each STYLES as s (s.id)}
		<label class="group relative block cursor-pointer">
			<input type="radio" name="style-{uid}" value={s.id} bind:group={value} class="peer sr-only" />
			<span
				class="style-name font-display peer-focus-visible:outline-subtitle block peer-focus-visible:outline-3 {big
					? 'text-[clamp(2.8rem,9.6vw,9.5rem)] leading-[0.92]'
					: 'text-xl leading-10'}"
			>
				{s.name}
			</span>
			{#if big}
				<span class="note text-screen block overflow-hidden text-lg lg:text-xl">{s.note}</span>
			{/if}
		</label>
	{/each}
</fieldset>

<style>
	.style-name {
		color: var(--color-dim);
		font-weight: 500;
		font-stretch: 62%;
		transition:
			font-stretch 0.35s var(--ease-land),
			font-weight 0.35s var(--ease-land),
			color 0.15s;
	}
	label:hover .style-name {
		color: var(--color-screen);
		font-stretch: 85%;
	}
	input:checked + .style-name {
		color: var(--color-subtitle);
		font-weight: 850;
		font-stretch: 125%;
	}
	.note {
		max-height: 0;
		opacity: 0;
		transition:
			max-height 0.3s,
			opacity 0.3s;
	}
	input:checked ~ .note {
		max-height: 4rem;
		padding-block: 0.6rem 0.8rem;
		opacity: 1;
	}
</style>
