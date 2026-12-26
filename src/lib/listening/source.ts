import type { AudioSource } from 'expo-audio';
import { isQaToolsEnabled } from '@/lib/qa-tools';
import type { Narration } from './model';

/** A reading that can be heard: the words with their times, and the sound itself. */
export interface Recording {
  /** The same reading has the same one, so opening it again goes on with it. */
  id: string;
  title: string;
  narration: Narration;
  sound: AudioSource;
}

/**
 * Not open to readers yet: no voice has been chosen, so nothing makes a
 * recording of a day. Until then only the sample below can be heard, in test
 * builds. A voice adds its recordings here, and `/listen` plays them as they are.
 */
export const isListeningOpen = (): boolean => isQaToolsEnabled();

export const SAMPLE_ID = 'sample';

/** One short reading in one voice, to hear and judge the four ways on a phone. */
export const sampleRecording = (): Recording => ({
  id: SAMPLE_ID,
  title: 'Mercy keeps its hours',
  narration: require('./sample.json') as Narration,
  sound: require('../../../assets/audio/listening/sample.m4a'),
});
