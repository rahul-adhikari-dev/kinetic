// Rebuilds src/lib/demo.json by running the real engine on the sample clip. Needs `npm run dev -- --port 5199`.
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
await page.goto('http://localhost:5199/');
await page.waitForTimeout(1500);
const demo = await page.evaluate(async () => {
	const { engine } = await import('/src/lib/engine/client.ts');
	const { readClip, toWords, peaks } = await import('/src/lib/media/audio.ts');
	const { info, pcm } = await readClip(await (await fetch('/demo/rice-1962.mp4')).blob());
	const lang = await engine.detect(pcm);
	const words = toWords(await engine.transcribe(pcm, lang), pcm, lang);
	const r = (n) => Math.round(n * 100) / 100;
	return { lang, duration: r(info.duration), words: words.map((w) => ({ ...w, start: r(w.start), end: r(w.end), loud: r(w.loud) })), wave: [...peaks(pcm, 1000)].map(r) };
});
await browser.close();
const { lang, ...data } = demo;
// The clip is cut mid-speech, so the engine trails off with "time..."; the sentence itself ends there.
data.words.at(-1).text = data.words.at(-1).text.replace(/\.+$/, '.');
writeFileSync('src/lib/demo.json', JSON.stringify(data));
console.log(`Detected ${lang}:`, data.words.map((w) => `${w.text}[${w.start}-${w.end}]`).join(' '));
