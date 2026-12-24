import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MUSIC } from './motion';

/** Unfold's own piano pieces, under the names the app gives them. */
export const PIECES = [
  { title: 'Morning by Morning', source: require('../../../assets/audio/piano/morning-light-blooms.m4a') },
  { title: 'Still Waters', source: require('../../../assets/audio/piano/river-thread.m4a') },
  { title: 'All My Days', source: require('../../../assets/audio/piano/a-lifetime-spent-with-you.m4a') },
  { title: 'Deep Calls to Deep', source: require('../../../assets/audio/piano/tideglass-drift.m4a') },
  { title: 'To the Hills', source: require('../../../assets/audio/piano/alpine-serenity.m4a') },
  { title: 'Brighter Still', source: require('../../../assets/audio/piano/daylight-sequence.m4a') },
  { title: 'The Heavens', source: require('../../../assets/audio/piano/galactic-drift.m4a') },
  { title: 'Held Together', source: require('../../../assets/audio/piano/static-harmony.m4a') },
  { title: 'Under Your Wings', source: require('../../../assets/audio/piano/silent-warmth.m4a') },
];
const BELL = require('../../../assets/audio/success-cues/new-day.wav');

export type Music = { on: boolean; title: string; toggle: () => void; next: () => void; fade: () => void; bell: () => void };

/** One piece after another, quietly. It starts only when the reader asks, and once something else stops it, it waits to be asked again. */
export function useMusic(): Music {
  const [on, setOn] = useState(false);
  const [piece, setPiece] = useState(0);
  const now = useRef(0);
  const player = useRef<AudioPlayer | null>(null);
  const bells = useRef<AudioPlayer | null>(null);
  const wanted = useRef(false);
  const begun = useRef(false);
  const doubt = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const ramp = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  const level = useCallback((to: number, ms: number, then?: () => void) => {
    const p = player.current;
    clearInterval(ramp.current);
    if (!p) return;
    const from = p.volume;
    const start = Date.now();
    ramp.current = setInterval(() => {
      const k = Math.min(1, (Date.now() - start) / ms);
      p.volume = from + (to - from) * k;
      if (k === 1) { clearInterval(ramp.current); then?.(); }
    }, 50);
  }, []);
  const load = useCallback((n: number) => {
    now.current = n;
    begun.current = false;
    setPiece(n);
    player.current?.replace(PIECES[n]!.source);
    if (wanted.current) player.current?.play();
  }, []);
  const next = useCallback(() => load((now.current + 1) % PIECES.length), [load]);
  const play = useCallback(() => {
    if (!player.current) {
      const p = createAudioPlayer(PIECES[now.current]!.source);
      p.volume = 0;
      p.addListener('playbackStatusUpdate', (s) => {
        if (!wanted.current) return;
        if (s.didJustFinish) { next(); return; }
        if (s.playing) { begun.current = true; clearTimeout(doubt.current); doubt.current = undefined; return; }
        // A call, another app, or headphones coming out. A piece still loading looks the same for an instant, so it is asked twice.
        if (!begun.current || doubt.current) return;
        doubt.current = setTimeout(() => {
          doubt.current = undefined;
          if (!wanted.current || p.playing || p.isBuffering) return;
          wanted.current = false;
          clearInterval(ramp.current);
          setOn(false);
        }, MUSIC.sure);
      });
      player.current = p;
    }
    wanted.current = true;
    begun.current = false;
    setOn(true);
    void setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'doNotMix', shouldPlayInBackground: false }).catch(() => undefined);
    player.current.play();
    level(MUSIC.volume, MUSIC.in);
  }, [level, next]);
  const quieten = useCallback((ms: number) => {
    if (!wanted.current) return;
    wanted.current = false;
    setOn(false);
    level(0, ms, () => player.current?.pause());
  }, [level]);
  /** One soft sound for a reader whose eyes are closed. On its own it keeps to the phone's silent switch. */
  const bell = useCallback(() => {
    if (!wanted.current) void setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => undefined);
    bells.current ??= createAudioPlayer(BELL);
    bells.current.volume = MUSIC.bell;
    void bells.current.seekTo(0).catch(() => undefined);
    bells.current.play();
  }, []);
  useEffect(() => () => { clearInterval(ramp.current); clearTimeout(doubt.current); wanted.current = false; player.current?.remove(); bells.current?.remove(); player.current = null; bells.current = null; }, []);

  return useMemo(() => ({
    on, title: PIECES[piece]!.title, next, bell,
    toggle: () => (wanted.current ? quieten(MUSIC.out) : play()),
    fade: () => quieten(MUSIC.away),
  }), [bell, next, on, piece, play, quieten]);
}
