import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

// BASE_PATH lets the same build live under a sub-path, e.g. GitHub Pages at /kinetic
const base = (process.env.BASE_PATH ?? '') as '' | `/${string}`;

export default defineConfig({
	plugins: [tailwindcss(), sveltekit({ adapter: adapter(), paths: { base } })],
	worker: { format: 'es' }
});
