import { useEffect } from 'react';
import type { AudioSource } from 'expo-audio';
import { isQaToolsEnabled } from '@/lib/qa-tools';
import { readListeningEnabled, refreshRemoteConfig, subscribeRemoteConfig } from '@/lib/remote-config';
import { useListeningChoices, type VoiceId } from './choices';
import type { Narration } from './model';

/** The day of a series that a recording is of. */
export interface HeardDay { devotionalId: string; dayNumber: number }

/** A reading that can be heard: the words with their times, and the sound itself. */
export interface Recording {
  /** The same reading in the same voice has the same one, so opening it again goes on with it. */
  id: string;
  title: string;
  narration: Narration;
  sound: AudioSource;
  /** Not there for the sample, which is no day and has one voice. */
  day?: HeardDay;
  voice?: VoiceId;
}

export const isSameDay = (one: HeardDay | undefined, other: HeardDay | undefined): boolean =>
  one !== undefined && other !== undefined && one.devotionalId === other.devotionalId && one.dayNumber === other.dayNumber;

/** Whether readings can be heard: in test builds always, for readers once the server says so. */
export const isListeningOpen = (): boolean => isQaToolsEnabled() || useListeningChoices.getState().open;

/** The same, and it follows the server. What it said last holds while the phone is offline. */
export function useListeningOpen(): boolean {
  const open = useListeningChoices((kept) => kept.open);
  useEffect(() => {
    const hear = () => {
      const says = readListeningEnabled();
      if (says !== null && says !== useListeningChoices.getState().open) useListeningChoices.setState({ open: says });
    };
    const unsubscribe = subscribeRemoteConfig(hear);
    hear();
    void refreshRemoteConfig();
    return unsubscribe;
  }, []);
  return open || isQaToolsEnabled();
}

export const SAMPLE_ID = 'sample';

/** One short reading in one voice, to hear and judge the four ways on a phone. */
export const sampleRecording = (): Recording => ({
  id: SAMPLE_ID,
  title: 'Mercy keeps its hours',
  narration: require('./sample.json') as Narration,
  sound: require('../../../assets/audio/listening/sample.m4a'),
});
