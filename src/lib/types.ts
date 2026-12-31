export interface Word {
	id: number;
	text: string;
	/** Seconds from the start of the video. */
	start: number;
	end: number;
	/** 0–1, how loudly the word was spoken relative to the rest of the clip. */
	loud: number;
	/** True when the word attaches to the previous one without a space. */
	join?: boolean;
}

export type RawWord = Pick<Word, 'text' | 'start' | 'end' | 'join'>;
