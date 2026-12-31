import {
	ALL_FORMATS,
	BlobSource,
	BufferTarget,
	Conversion,
	ConversionCanceledError,
	Input,
	Mp4OutputFormat,
	Output,
	QUALITY_HIGH
} from 'mediabunny';
import { drawCaptions, phrasesFor, type Look } from '../captions/draw';
import { loadFonts } from '../langs';
import type { Word } from '../types';

const LONG_EDGE = 1920;
const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

export interface ExportJob {
	/** Resolves to null if cancelled. */
	done: Promise<Blob | null>;
	cancel(): void;
}

export function exportVideo(file: Blob, words: Word[], look: Look, onProgress: (p: number) => void): ExportJob {
	let conversion: Conversion | null = null;
	let cancelled = false;

	const run = async (): Promise<Blob | null> => {
		await loadFonts(look.lang, words.map((w) => w.text).join(' '));
		const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
		try {
			const track = await input.getPrimaryVideoTrack();
			if (!track) throw new Error('This file has no picture.');
			const [dw, dh] = await Promise.all([track.getDisplayWidth(), track.getDisplayHeight()]);
			const k = Math.min(1, LONG_EDGE / Math.max(dw, dh));
			const W = even(dw * k);
			const H = even(dh * k);
			const canvas = new OffscreenCanvas(W, H);
			const ctx = canvas.getContext('2d', { alpha: false })!;
			const phrases = phrasesFor(words, look.style);
			const target = new BufferTarget();
			const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });

			conversion = await Conversion.init({
				input,
				output,
				tracks: 'primary',
				video: {
					codec: 'avc',
					quality: QUALITY_HIGH,
					forceTranscode: true,
					allowTransformationMetadata: false,
					processedWidth: W,
					processedHeight: H,
					process(sample) {
						sample.draw(ctx, 0, 0, W, H);
						drawCaptions(ctx, W, H, phrases, sample.timestamp, look);
						return canvas;
					}
				}
			});
			if (!conversion.isValid || conversion.discardedTracks.some((d) => d.track.type === 'audio')) {
				throw new Error('This browser cannot save that video as an MP4. Try the latest desktop Chrome.');
			}
			if (cancelled) return null;
			conversion.onProgress = onProgress;
			await conversion.execute();
			return new Blob([target.buffer!], { type: 'video/mp4' });
		} catch (e) {
			if (cancelled || e instanceof ConversionCanceledError) return null;
			throw e;
		} finally {
			input.dispose();
		}
	};

	return {
		done: run(),
		cancel() {
			cancelled = true;
			void conversion?.cancel();
		}
	};
}
