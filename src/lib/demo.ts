import data from './demo.json';
import type { Word } from './types';

// NASA footage of President Kennedy at Rice University, 12 September 1962. Transcribed by Kinetic itself.
export const DEMO = data as { duration: number; words: Word[]; wave: number[] };
export const DEMO_FILE = 'demo/rice-1962.mp4';
