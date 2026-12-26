import { Directory, File, Paths } from 'expo-file-system';
import { create } from 'zustand';
import { getAuthHeaders, PRIMARY_BACKEND_URL } from '@/lib/api-config';
import { fetchVerse, fetchVerseLocal } from '@/lib/bible-api';
import type { BibleTranslation } from '@/lib/bible-db';
import { authenticatedFetch } from '@/lib/device-credential';
import { logger } from '@/lib/logger';
import type { DevotionalDay } from '@/lib/store';
import type { VoiceId } from './choices';
import type { Narration } from './model';
import { isSameDay, type HeardDay, type Recording } from './source';
import { dayToSay } from './spoken';

export const LISTENING_DIRECTORY = 'listening';
/** Those heard last stay on the phone, about 2 MB each. The phone may take them back, and then they are made again. */
const KEEPS = 14;
/** The server answers within half a minute, also when the reading isn't ready yet. */
const ANSWERS = 45_000;
/** Before it asks again. */
const RESTS = 1500;
/** Asked too often, it waits for its turn if that comes within this (seconds). */
const SOON = 90;
/** So many cut lines in a row are no line at all. One comes from the app going out of sight. */
const CUTS = 3;
/** So many answers in a row that it is still waking, about two minutes of them. Counted, since the clock also runs while the app is out of sight. */
const WAKES = 25;
/** It has an answer for every reading long before this many. */
const ASKS = 300;
/** So many readings are asked for at the same time: the one that is wanted now, and one that is made ahead. */
const AT_ONCE = 2;

export type WhyNot = 'offline' | 'limit' | 'long' | 'away';
export class NotHeard extends Error {
  constructor(readonly why: WhyNot) {
    super(why);
    this.name = 'NotHeard';
  }
}

export interface WhatToHear { heard: HeardDay; day: DevotionalDay; voice: VoiceId; translation: BibleTranslation }

/** How far each reading that is being made has come, 0 to 1. */
export const useMaking = create<Record<string, number>>(() => ({}));

const mix = (value: string, seed: number): string => {
  let hash = seed;
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16).padStart(8, '0');
};

/** One name for these words in this voice. A day that was written anew has another. */
export function nameOf({ heard, day, voice, translation }: WhatToHear): string {
  const all = JSON.stringify([heard.devotionalId, heard.dayNumber, voice, translation, day.title, day.scriptureReference, day.scriptureText, day.bodyText, day.closingPrayer]);
  return `${mix(all, 2166136261)}${mix(all, 52711)}`;
}

const shelf = () => new Directory(Paths.cache, LISTENING_DIRECTORY);
const soundOf = (name: string) => new File(shelf(), `${name}.m4a`);
const wordsOf = (name: string) => new File(shelf(), `${name}.json`);

const asRecording = ({ heard, day, voice }: WhatToHear, name: string, narration: Narration): Recording =>
  ({ id: name, title: day.title, narration, sound: { uri: soundOf(name).uri }, day: heard, voice });

/** The recording, if it is on the phone. */
export function keptRecording(what: WhatToHear): Recording | null {
  const name = nameOf(what);
  try {
    const words = wordsOf(name);
    if (!words.exists) return null;
    const { bytes, narration } = JSON.parse(words.textSync()) as Omit<Made, 'id'>;
    // A late download of an earlier try may have cut it short, and then it is made again.
    return soundOf(name).size === bytes ? asRecording(what, name, narration) : null;
  } catch (error) {
    logger.warn('[Listening] a recording could not be read', error);
    return null;
  }
}

/** The passage as the page shows it: from the reader's own Bible, and as the day brought it where there is none. */
async function passageOf({ day, translation }: WhatToHear): Promise<string> {
  try {
    const own = await fetchVerseLocal(day.scriptureReference, translation);
    if (own?.passage) return own.passage.verses.map(({ text }) => text).join(' ');
    return (await fetchVerse(day.scriptureReference, 'web'))?.text || day.scriptureText;
  } catch {
    return day.scriptureText;
  }
}

const rest = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

interface Made { id: string; bytes: number; narration: Narration }

function madeFrom(answer: unknown): Made {
  const { id, bytes, narration } = (answer ?? {}) as Partial<Made>;
  if (typeof id !== 'string' || typeof bytes !== 'number' || !narration || !Array.isArray(narration.parts) || !(narration.seconds > 0) || typeof narration.loudness !== 'string') throw new NotHeard('away');
  return { id, bytes, narration };
}

interface Refused { error?: { code?: string; retryAfter?: number } }

/** Asks until it is made. `stop` ends it, and what is on its way with it. */
async function askFor(body: string, stop: AbortSignal, tell: (share: number) => void): Promise<Made> {
  let cuts = 0;
  let wakes = 0;
  for (let asks = 0; asks < ASKS; asks++) {
    const waits = new AbortController();
    const end = () => waits.abort();
    const timer = setTimeout(end, ANSWERS);
    stop.addEventListener('abort', end);
    let status = 0;
    let answer: unknown;
    let cut = false;
    try {
      const headers = await getAuthHeaders();
      if (!stop.aborted) {
        const response = await authenticatedFetch(`${PRIMARY_BACKEND_URL}/api/listening/read`, { method: 'POST', headers, body, signal: waits.signal });
        status = response.status;
        answer = status === 200 || status === 202 ? await response.json() : await response.json().catch(() => null);
      }
    } catch {
      cut = true;
    } finally {
      clearTimeout(timer);
      stop.removeEventListener('abort', end);
    }
    if (stop.aborted) throw new NotHeard('away');
    const { code, retryAfter } = (answer as Refused | null | undefined)?.error ?? {};
    // Our server says so in its own words when listening is closed. Another 500 comes while it is replaced, and is soon over.
    const replaced = status >= 500 && code !== 'LISTENING_UNAVAILABLE';
    cuts = cut || replaced ? cuts + 1 : 0;
    if (cuts >= CUTS) throw new NotHeard(replaced ? 'away' : 'offline');
    if (status === 200 && !cut) return madeFrom(answer);
    if (status === 413) throw new NotHeard('long');
    let pause = RESTS;
    if (cut || replaced) {
      // Once more.
    } else if (status === 202) {
      const { share, waking } = (answer ?? {}) as { share?: unknown; waking?: unknown };
      if (waking !== true) {
        wakes = 0;
        tell(Number(share) || 0);
      } else if (++wakes >= WAKES) throw new NotHeard('away');
    } else if (status === 429) {
      // The day's readings are used up. Any other limit is over soon.
      if (code === 'LISTENING_LIMIT') throw new NotHeard('limit');
      if (!(Number(retryAfter) <= SOON)) throw new NotHeard('away');
      pause = Math.max(RESTS, Number(retryAfter) * 1000);
    } else throw new NotHeard('away');
    await rest(pause);
    if (stop.aborted) throw new NotHeard('away');
  }
  throw new NotHeard('away');
}

/** Only those heard last stay. */
function tidy(): void {
  try {
    const files = shelf().list().filter((one): one is File => one instanceof File);
    const words = files.filter(({ name }) => name.endsWith('.json')).sort((a, b) => (b.modificationTime ?? 0) - (a.modificationTime ?? 0));
    const stays = new Set([...words.slice(0, KEEPS).map(({ name }) => name.slice(0, -'.json'.length)), ...underWay.keys()]);
    for (const one of files) if (!stays.has(one.name.replace(/\.[^.]+$/, ''))) one.delete();
  } catch (error) {
    logger.warn('[Listening] old recordings could not be let go', error);
  }
}

/** It is being heard, so it is one of those that stay. */
export function heardNow(what: WhatToHear): void {
  try {
    const words = wordsOf(nameOf(what));
    if (words.exists) words.write(words.textSync());
  } catch (error) {
    logger.warn('[Listening] a recording could not be kept longer', error);
  }
}

/** Lets go of a sound that didn't come whole or isn't wanted, unless the same reading was asked for again and has one there. */
function dropSound(name: string, stop: AbortSignal): void {
  if (stop.aborted && (underWay.has(name) || wordsOf(name).exists)) return;
  const sound = soundOf(name);
  if (sound.exists) sound.delete();
}

async function fetchSound({ id, bytes }: Made, name: string, stop: AbortSignal): Promise<boolean> {
  const sound = soundOf(name);
  try {
    await File.downloadFileAsync(`${PRIMARY_BACKEND_URL}/api/listening/sound/${id}`, sound, { headers: await getAuthHeaders(), idempotent: true });
    // Half a sound would break off in the middle of the reading.
    if (sound.size === bytes) return true;
    logger.warn('[Listening] the sound came incomplete');
  } catch (error) {
    logger.warn('[Listening] the sound did not come', error);
  }
  dropSound(name, stop);
  return false;
}

async function make(what: WhatToHear, name: string, stop: AbortSignal): Promise<Recording> {
  const body = JSON.stringify({ voice: what.voice, parts: dayToSay(what.day, await passageOf(what)) });
  const directory = shelf();
  // The app may go out of sight while the sound comes, and the server keeps it for a few minutes only. So it is asked for twice.
  for (let tries = 0; tries < 2; tries++) {
    const made = await askFor(body, stop, (share) => { if (!stop.aborted) useMaking.setState({ [name]: share }); });
    if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
    const came = await fetchSound(made, name, stop);
    if (stop.aborted) {
      dropSound(name, stop);
      throw new NotHeard('away');
    }
    if (!came) continue;
    // Last: a recording is there once its words are.
    wordsOf(name).write(JSON.stringify({ bytes: made.bytes, narration: made.narration }));
    tidy();
    return asRecording(what, name, made.narration);
  }
  throw new NotHeard('offline');
}

interface Making { heard: HeardDay; stop: AbortController; made: Promise<Recording> }
const underWay = new Map<string, Making>();

function letGoOf(name: string): void {
  underWay.get(name)?.stop.abort();
  underWay.delete(name);
  useMaking.setState(({ [name]: _, ...others }) => others, true);
}

/** The recording of a day, from the phone or made now. Whoever asks for the same meanwhile gets the same one. Rejects with `NotHeard`. */
export function recordingOf(what: WhatToHear): Promise<Recording> {
  const kept = keptRecording(what);
  if (kept) return Promise.resolve(kept);
  const name = nameOf(what);
  const known = underWay.get(name);
  if (known) return known.made;
  // Another voice for the same day isn't wanted any more, nor is a day from before the last one.
  for (const [other, { heard }] of underWay) if (isSameDay(heard, what.heard)) letGoOf(other);
  for (const other of [...underWay.keys()].slice(0, Math.max(0, underWay.size - AT_ONCE + 1))) letGoOf(other);
  const stop = new AbortController();
  const made = make(what, name, stop.signal).catch((error: unknown) => {
    if (error instanceof NotHeard) throw error;
    logger.warn('[Listening] a recording could not be made', error);
    throw new NotHeard('away');
  }).finally(() => { if (underWay.get(name)?.stop === stop) letGoOf(name); });
  underWay.set(name, { heard: what.heard, stop, made });
  return made;
}

/** Lets go of every recording, and of those being made. */
export function forgetRecordings(): void {
  for (const name of [...underWay.keys()]) letGoOf(name);
  const directory = shelf();
  if (directory.exists) directory.delete();
}
