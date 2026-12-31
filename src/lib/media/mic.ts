// Microphone audio as 16 kHz mono chunks, plus a level for the type to move to.
const PROCESSOR = `registerProcessor('tap', class extends AudioWorkletProcessor {
	buf = new Float32Array(1600); n = 0;
	process([input]) {
		const ch = input[0];
		if (ch) for (const v of ch) {
			this.buf[this.n++] = v;
			if (this.n === 1600) { this.port.postMessage(this.buf, [this.buf.buffer]); this.buf = new Float32Array(1600); this.n = 0; }
		}
		return true;
	}
})`;

export interface Mic {
	/** 0–1, adjusts to how loudly this person speaks. */
	level(): number;
	stop(): void;
}

export async function openMic(onAudio: (pcm: Float32Array<ArrayBuffer>) => void): Promise<Mic> {
	const stream = await navigator.mediaDevices
		.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
		.catch((e: DOMException) => {
			throw new Error(
				e.name === 'NotFoundError'
					? 'No microphone was found. Connect one and try again.'
					: 'The microphone is blocked. Allow it in the address bar, then try again.'
			);
		});
	const ctx = new AudioContext({ sampleRate: 16000 });
	const url = URL.createObjectURL(new Blob([PROCESSOR], { type: 'text/javascript' }));
	const stop = () => {
		stream.getTracks().forEach((t) => t.stop());
		void ctx.close();
	};
	try {
		await ctx.audioWorklet.addModule(url);
	} catch (e) {
		stop();
		throw e;
	} finally {
		URL.revokeObjectURL(url);
	}
	const source = ctx.createMediaStreamSource(stream);
	const tap = new AudioWorkletNode(ctx, 'tap', { numberOfOutputs: 0 });
	tap.port.onmessage = (e) => onAudio(e.data);
	const meter = new AnalyserNode(ctx, { fftSize: 512, smoothingTimeConstant: 0 });
	source.connect(tap);
	source.connect(meter);

	const buf = new Float32Array(meter.fftSize);
	let top = 0.08;
	return {
		level() {
			meter.getFloatTimeDomainData(buf);
			const rms = Math.sqrt(buf.reduce((n, v) => n + v * v, 0) / buf.length);
			top = Math.max(0.05, top * 0.998, rms);
			return Math.max(0, Math.min(1, (rms / top - 0.08) / 0.8));
		},
		stop
	};
}
