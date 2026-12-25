import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Dimensions } from 'react-native';
import { STARS, type WelcomePlace } from '@/components/welcome/welcome-touch';
import { Narrative } from '@/constants/animations';
import { horizonDrop, planSky, skyFigureFor, skyGeometry } from '@/lib/sky-figures';
import { measureSky, readSkyFrame } from '@/lib/today-sky-frame';
import { useUIState } from '@/lib/ui-state';
import { beginWelcome, endWelcome, useWelcomeBack } from '@/lib/welcome-back';

/** The series whose sky Today shows. */
interface TodaySky {
  seriesId: string | undefined;
  begun?: string;
  totalDays: number;
  readDays: readonly number[] | undefined;
}

/** Where Today's horizon and its latest stars are. Null until Today has been laid out. */
export function welcomePlace({ seriesId, begun, totalDays, readDays }: TodaySky): WelcomePlace | null {
  const { width, height } = Dimensions.get('window');
  const sky = readSkyFrame({ width, height });
  if (!sky) return null;
  const { horizon, place } = skyGeometry(sky.width, sky.height);
  const { stars } = seriesId ? planSky(skyFigureFor(seriesId, begun), totalDays) : { stars: [] };
  const lamp = useUIState.getState().tabBarRowRect;
  return {
    width,
    height,
    middle: sky.x + sky.width / 2,
    half: sky.width / 2,
    horizon: sky.y + horizon,
    drop: horizonDrop(sky.width),
    stars: (readDays ?? []).flatMap((day) => stars[day - 1] ?? []).slice(-STARS).map((star) => {
      const at = place(star);
      return { x: sky.x + at.x, y: sky.y + at.y };
    }),
    lamp: lamp ? { x: lamp.x + lamp.width / 2, y: lamp.y + lamp.height / 2 } : { x: width / 2, y: height },
  };
}

/** One frame and then some, for the page to have moved. */
const MOVED_MS = 100;

interface WelcomeOnToday extends TodaySky {
  /** Today is the page in front. */
  front: boolean;
  /** Nothing else is going on there. */
  ready: boolean;
  name: string | undefined;
  /** Scrolls Today to its top, where a welcome ends. */
  toTop: () => void;
}

/** Today lets a welcome begin once it has come to rest, and takes it back when another page comes in front. */
export function useWelcomeOnToday({ front, ready, name, toTop, seriesId, begun, totalDays, readDays }: WelcomeOnToday) {
  const waits = useWelcomeBack((state) => state.until > 0);
  // Android may keep a second Today under this one, which must not end a welcome that isn't its own.
  const mine = useRef(false);
  useEffect(() => {
    if (!front) return;
    return () => {
      if (mine.current && useWelcomeBack.getState().shown) endWelcome();
      mine.current = false;
    };
  }, [front]);
  useEffect(() => {
    if (!front || !ready || !waits) return;
    let left = false;
    const timer = setTimeout(async () => {
      // A screen reader reads Today's own words instead.
      const spoken = await AccessibilityInfo.isScreenReaderEnabled().catch(() => false);
      if (left) return;
      if (spoken) {
        endWelcome();
        return;
      }
      // Whoever comes to Today late is left where they are.
      if (Date.now() >= useWelcomeBack.getState().until) return;
      toTop();
      await new Promise((moved) => { setTimeout(moved, MOVED_MS); });
      if (left) return;
      await measureSky();
      if (left) return;
      const place = welcomePlace({ seriesId, begun, totalDays, readDays });
      if (!place) return;
      beginWelcome({ name: name?.trim().split(/\s+/)[0] ?? '', place });
      mine.current = useWelcomeBack.getState().shown !== null;
    }, Narrative.settle);
    return () => {
      left = true;
      clearTimeout(timer);
    };
  }, [begun, front, name, readDays, ready, seriesId, toTop, totalDays, waits]);
}
