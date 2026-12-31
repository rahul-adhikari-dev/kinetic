import { joinText, type Phrase } from './group';

export function stamp(t: number): string {
	const ms = Math.max(0, Math.round(t * 1000));
	const pad = (n: number, w = 2) => String(n).padStart(w, '0');
	return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
}

export const toSrt = (phrases: Phrase[]) =>
	phrases.map((p, i) => `${i + 1}\n${stamp(p.start)} --> ${stamp(p.end)}\n${joinText(p.words)}\n`).join('\n');
