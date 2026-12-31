// End-to-end check of the production build in real Chrome: `npm run build && npm run test:e2e`.
// The first run downloads about 40 MB of speech models.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

const server = await preview({ preview: { port: 4188, strictPort: true }, logLevel: 'error' });
const base = 'http://localhost:4188/';
const browser = await chromium.launch({ channel: 'chrome' });
mkdirSync('tests/out', { recursive: true });
const problems = [];

async function check(name, run) {
	const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
	context.setDefaultTimeout(40_000);
	const page = await context.newPage();
	page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
	try {
		await run(page, context);
		console.log(`ok    ${name}`);
	} catch (e) {
		problems.push(`${name}: ${e.message}`);
		console.log(`FAIL  ${name}\n${e.message}`);
	} finally {
		await context.close();
	}
}

const word = (page, text) => page.locator('[data-word]').filter({ hasText: new RegExp(`^${text}$`) }).first();
const save = async (page) => {
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Save video' }).click();
	return download;
};

await Promise.all([
	check('sample clip: edit, undo, retime, export', async (page) => {
		await page.goto(base);
		await page.getByRole('button', { name: 'Edit this clip' }).click();
		await word(page, 'space').dblclick();
		await page.getByLabel('Edit word').fill('outer space');
		await page.keyboard.press('Enter');
		await word(page, 'outer').waitFor();
		await page.keyboard.press('ControlOrMeta+z');
		await word(page, 'outer').waitFor({ state: 'detached' });

		const block = page.getByRole('button', { name: /^exploration, / });
		const before = await block.getAttribute('aria-label');
		const box = await block.boundingBox();
		await page.mouse.move(box.x + box.width - 3, box.y + 10);
		await page.mouse.down();
		await page.mouse.move(box.x + box.width - 40, box.y + 10, { steps: 4 });
		await page.mouse.up();
		assert.notEqual(await block.getAttribute('aria-label'), before, 'dragging an edge should retime the word');

		await page.getByText('Marquee', { exact: true }).click();
		const file = await save(page);
		assert.match(file.suggestedFilename(), /-captions\.mp4$/);
		await file.saveAs('tests/out/sample.mp4');
	}),

	check('own video: detect, transcribe, then again offline', async (page, context) => {
		await page.goto(base + 'studio');
		await page.evaluate(() => navigator.serviceWorker.ready);
		const input = page.locator('input[type=file]');
		await input.setInputFiles('static/demo/rice-1962.mp4');
		await page.getByRole('button', { name: 'Save video' }).waitFor();
		assert.match(await page.getByRole('button', { name: /^Language in the video/ }).textContent(), /English/);
		await word(page, 'adventures').waitFor();

		await context.setOffline(true);
		page.on('dialog', (d) => d.accept());
		await page.reload();
		await input.setInputFiles('static/demo/rice-1962.mp4');
		await word(page, 'adventures').waitFor();
	}),

	check('a file that is not a video explains itself', async (page) => {
		await page.goto(base + 'studio');
		await page.waitForLoadState('networkidle');
		await page.locator('input[type=file]').setInputFiles({ name: 'notes.mp4', mimeType: 'video/mp4', buffer: Buffer.from('not a video') });
		await page.getByRole('alert').filter({ hasText: 'could not be read as a video' }).waitFor();
	}),

	check('language picker finds languages by either name', async (page) => {
		await page.goto(base + 'studio');
		await page.waitForLoadState('networkidle');
		await page.getByRole('button', { name: /^Language in the video/ }).click();
		await page.getByRole('searchbox').fill('தமிழ்');
		await page.keyboard.press('Enter');
		await page.getByRole('button', { name: 'Language in the video: Tamil' }).waitFor();
	}),

	check('fits a phone screen', async (page) => {
		await page.setViewportSize({ width: 390, height: 844 });
		for (const path of ['', 'studio']) {
			await page.goto(base + path);
			await page.waitForTimeout(800);
			assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `/${path} scrolls sideways`);
		}
	})
]);

await browser.close();
await server.close();
if (problems.length) {
	console.error('\n' + problems.join('\n'));
	process.exit(1);
}
process.exit(0);
