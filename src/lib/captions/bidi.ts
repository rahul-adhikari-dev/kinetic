const RTL_LETTER = /[\p{sc=Arabic}\p{sc=Hebrew}]/u;

/** The left-to-right screen order of words in a line, keeping English phrases inside RTL text readable. */
export function visualOrder<T>(line: T[], text: (t: T) => string, rtl: boolean): T[] {
	if (!rtl) return line;
	const runs: T[][] = [];
	let lastRtl: boolean | null = null;
	for (const t of line) {
		const isRtl = RTL_LETTER.test(text(t));
		if (!isRtl && lastRtl === false) runs[runs.length - 1].push(t);
		else runs.push([t]);
		lastRtl = isRtl;
	}
	return runs.reverse().flat();
}
