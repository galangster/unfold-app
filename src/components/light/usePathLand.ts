import { useCallback, useEffect, useMemo, useRef } from 'react';
import { runOnJS, runOnUI, useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { Ease } from '@/constants/animations';
import { Flow, Sunlit } from '@/constants/light';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { lampAt, restingAt, ringFrom, stepPath, within, type Goals, type PathMoment, type PathPage, type PathWants } from '@/lib/path-land';
import { takePath } from '@/lib/path-handover';
import { channels } from './LightField';
import { useLightSeen } from './useLightSeen';

export type PathUniforms = Record<string, number | number[]>;

/** The shader draws this many sparks at once. */
const SPARKS = 12;
/** One spark's way to the light, and how much later each next one leaves (ms). */
const SPARK = { lasts: 2300, apart: 95 };
const NO_SPARKS = Array.from({ length: SPARKS * 4 }, () => 0);
const WARM = channels(Sunlit.warm);

/** How long someone's words take to go into the light (ms). */
export const giveLasts = (sparks: number) => SPARK.lasts + (Math.min(sparks, SPARKS) - 1) * SPARK.apart;

interface Giving { from: { x: number; y: number }[]; passed: number }

/**
 * The land's own clock, and everything that glides on it. `goals` is where the
 * page wants things to be; from there each finds its own way and arrives at
 * rest, however often it is sent elsewhere. All of it is worked out together,
 * sixty times a second at most, so nothing can part. It starts from where the
 * screen before left it (`lib/path-handover`).
 */
export function usePathLand({ page, goals, days, walks = false }: {
  page: PathPage;
  goals: Goals;
  days: number;
  /** The light walks there and back along the days by itself. */
  walks?: boolean;
}) {
  const { reducedMotion: still } = useAccessibleAnimation();
  const seen = useLightSeen();
  const moves = seen && !still;
  const start = useRef<PathMoment | null>(null);
  start.current ??= takePath() ?? restingAt({ ...goals, told: 0, sun: 0 }, still ? Flow.still : 0);
  const now = useSharedValue<PathMoment>(start.current);
  const wants = useSharedValue<PathWants>({ goals, walk: { days, goes: walks }, held: false, moves, still });
  const giving = useSharedValue<Giving | null>(null);
  const owed = useSharedValue(0);
  /** Since anything was last asked of it. A page left open comes to rest. */
  const idle = useSharedValue(0);
  const from = useRef({ x: goals.x, y: goals.y });
  const stop = useRef(() => {});
  const asked = useRef(0);
  const ask = useSharedValue(0);
  // It can be asked for something new while the word that it has come to rest is on its way.
  const rest = useCallback((number: number) => { if (asked.current === number) stop.current(); }, []);

  const step = useCallback(({ timeSincePreviousFrame }: { timeSincePreviousFrame: number | null }) => {
    'worklet';
    owed.value += Math.min(timeSincePreviousFrame ?? 0, 50);
    // A screen that is drawn twice as often waits for its second frame.
    if (owed.value < Flow.frame * 0.75) return;
    const passed = owed.value;
    owed.value = 0;
    idle.value += passed;
    let want = wants.value;
    if (idle.value > Flow.lasts) {
      want = { ...want, goals: { ...want.goals, pace: 0 }, walk: { ...want.walk, goes: false } };
    }
    const next = stepPath(now.value, passed, want);
    now.value = next;
    const given = giving.value;
    if (given) {
      const gone = given.passed + passed;
      giving.value = gone > SPARK.lasts + given.from.length * SPARK.apart ? null : { ...given, passed: gone };
    } else if (next.rests && !want.held) runOnJS(rest)(ask.value);
  }, [ask, giving, idle, now, owed, rest, wants]);
  const flow = useFrameCallback(step, false);

  useEffect(() => {
    stop.current = () => flow.setActive(false);
    return () => flow.setActive(false);
  }, [flow]);
  const wake = useCallback(() => {
    asked.current += 1;
    ask.value = asked.current;
    idle.value = 0;
    flow.setActive(true);
  }, [ask, flow, idle]);
  /** What the page wants once no finger has the light. */
  const asks = useSharedValue(goals);
  useEffect(() => {
    runOnUI(() => {
      'worklet';
      const { held, goals: { x, y, day, days: shown } } = wants.value;
      asks.value = goals;
      // A choice made on the way must not take the light out of the hand that made it.
      wants.value = { goals: held ? { ...goals, x, y, day, days: shown } : goals, walk: { days, goes: walks }, held, moves, still };
    })();
    wake();
  }, [asks, days, goals, moves, still, wake, walks, wants]);

  /** A finger has the light, here on the page or at this day on the path. Both run on the UI thread. */
  const carry = useCallback((to: { x: number; y: number } | { day: number }) => {
    'worklet';
    const want = wants.value;
    // The land may have come to rest since.
    if (!want.held) runOnJS(wake)();
    wants.value = { ...want, held: true, goals: 'day' in to ? { ...want.goals, day: to.day, days: to.day } : { ...want.goals, x: to.x, y: to.y } };
    idle.value = 0;
  }, [idle, wake, wants]);
  const letGo = useCallback(() => {
    'worklet';
    wants.value = { ...wants.value, held: false, goals: asks.value };
    runOnJS(wake)();
  }, [asks, wake, wants]);

  /** Sends a ring of light out over the land. */
  const ring = useCallback((x: number, y: number) => {
    if (still) return;
    runOnUI(() => {
      'worklet';
      now.value = ringFrom(now.value, x, y);
    })();
    wake();
  }, [now, still, wake]);

  /** What someone wrote goes into the light, from these places on the page. */
  const give = useCallback((places: { x: number; y: number }[]) => {
    if (still || !places.length) return;
    const every = Math.max(1, places.length / SPARKS);
    giving.value = { from: Array.from({ length: Math.min(SPARKS, places.length) }, (_, index) => places[Math.floor(index * every)]), passed: 0 };
    wake();
  }, [giving, still, wake]);

  const seconds = useDerivedValue(() => (now.value.clock / 1000) * Flow.pace);
  const fixed = useMemo(() => ({
    u_warm: WARM,
    u_horizon: page.horizon,
    u_scale: page.scale,
    u_near: page.near,
    u_from: [from.current.x, from.current.y],
    u_hush: 0,
  }), [page]);
  const uniforms = useDerivedValue<PathUniforms>(() => {
    const { at, rings } = now.value;
    const lamp = lampAt(page, at);
    const given = giving.value;
    let sparks = NO_SPARKS;
    if (given) {
      sparks = [];
      for (let index = 0; index < SPARKS; index++) {
        const place = given.from[index];
        const share = place ? within((given.passed - index * SPARK.apart) / SPARK.lasts, 0, 1) : 0;
        if (share <= 0 || share >= 1) sparks.push(0, 0, 0, 0);
        else {
          const way = Ease.loop(share);
          // Down first, then in: they fall like something let go, and are taken up.
          sparks.push(
            place.x + (lamp.x - place.x) * way * way,
            place.y + (lamp.y - place.y) * way,
            2.6 - way,
            Math.min(1, share * 7, (1 - share) * 9),
          );
        }
      }
    }
    return {
      ...fixed,
      u_told: at.told,
      u_calm: at.calm,
      u_peak: at.peak,
      u_dawn: at.dawn,
      u_sky: at.sky,
      u_rain: at.rain,
      u_sun: at.sun,
      u_quiet: at.quiet,
      u_foot: at.foot,
      u_kept: at.kept,
      u_days: at.days,
      u_day: at.day,
      u_way: at.way,
      u_lamp: at.lamp * (0.9 + 0.35 * at.warm),
      u_at: [lamp.x, lamp.y],
      u_give: sparks,
      u_gives: given ? 1 : 0,
      u_touch0: [rings[0].x, rings[0].y, rings[0].gone],
      u_touch1: [rings[1].x, rings[1].y, rings[1].gone],
      u_touch2: [rings[2].x, rings[2].y, rings[2].gone],
      u_touch3: [rings[3].x, rings[3].y, rings[3].gone],
    };
  });

  return { now, seconds, uniforms, carry, letGo, ring, give };
}
