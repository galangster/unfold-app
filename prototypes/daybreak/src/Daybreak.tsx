import { LinearGradient } from 'expo-linear-gradient';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, type LayoutChangeEvent, PixelRatio, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, FadeIn, FadeOut, scrollTo, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { BESIDE, BODY, DAY, PROMISE, PSALM, QUIET_WORDS, SHORT } from './content';
import { feel } from './feel';
import { useHingeAngle } from './hinge';
import { clearOf, firstMarks, firstSun, PAGE, quietSun, rest, spot, sunAt, useFrame, type Frame, type Marks } from './layout';
import { AMEN, ASK, GLIDE, FADE, FIRST_LIGHT, HOME, LONG, SHIFT, IN_OUT, KEEP, LEAVE, LIFT, NIGHT, OPEN, OUT, OWN, PRESS, PULL, QUIET, ramp, READ, REDUCED, RISING, SKY as TIME, TOOLS } from './motion';
import { useMusic } from './music';
import { Bars } from './parts/Bars';
import { Glass } from './parts/Glass';
import { Page, useLift } from './parts/Lift';
import { QUIET_SHEET, QuietSheet } from './parts/QuietSheet';
import { TEXT, TextSheet } from './parts/TextSheet';
import { Meter } from './parts/Meter';
import { Morning } from './parts/Morning';
import { useHour } from './hour';
import { Field } from './parts/Field';
import { Fade, LEAST, Paper, Sun, Told, type Rows } from './parts/Paper';
import { Button } from './parts/Button';
import { scripture } from './parts/Scripture';
import { Spark, type SparkHandle } from './parts/Spark';
import { Studio } from './parts/Studio';
import { Verse } from './parts/Verse';
import { Week, type WeekHandle } from './parts/Week';
import { Words, type WordsHandle } from './parts/Words';
import { NO_END, Sky, useSky, type SkyHandle } from './sky/Sky';
import { light3, morningOf, nightOf, sunriseOf, useTheme, WARMTH, type Theme } from './theme';
import { SPACE, TOUCH } from './space';
import { face, LEADING, SIZE } from './type';

function useSetting(ask: () => Promise<boolean>, event: 'reduceMotionChanged' | 'screenReaderChanged'): boolean {
  const [value, set] = useState(false);
  useEffect(() => {
    let on = true;
    void ask().then((v) => { if (on) set(v); });
    const sub = AccessibilityInfo.addEventListener(event, set);
    return () => { on = false; sub.remove(); };
  }, []); // eslint-disable-line
  return value;
}
const useStill = () => useSetting(() => AccessibilityInfo.isReduceMotionEnabled(), 'reduceMotionChanged');
/** Browsers can't tell, and always answer yes. */
const useSpoken = () => useSetting(() => (process.env.EXPO_OS === 'web' ? Promise.resolve(false) : AccessibilityInfo.isScreenReaderEnabled()), 'screenReaderChanged');

/** The first morning, Today and its reading, and the finish. */
type Place = 'first' | 'day' | 'fin';
/** This build keeps nothing between launches, so the first morning is asked for: hold the greeting on Today, or open the web page with #first. */
const asked = (hash: string) => process.env.EXPO_OS === 'web' && typeof location !== 'undefined' && location.hash === hash;
const FROM_FIRST = asked('#first');
type Staying = 'no' | 'on' | 'up';

export function Daybreak() {
  const [picked, setPicked] = useState<boolean | null>(null);
  // Today is under the reader's own sky. The reading ends in the morning, whatever the hour.
  const hour = useHour();
  const [late, setLate] = useState(hour.late);
  const theme = useTheme(picked, late);
  const still = useStill();
  const spoken = useSpoken();
  const music = useMusic();
  const frame = useFrame();
  const [hero, setHero] = useState({ top: 0, under: 0 });
  const f = useMemo(() => clearOf(frame, hero.top, hero.under), [frame, hero]);
  const duo = f.kind !== 'phone';
  const shape = duo ? 'duo' : 'phone';
  const room = f.kind === 'open' ? PAGE.open : PAGE[shape];
  /** How far under the top the psalm comes to rest. */
  const band = duo ? -30 : 26;
  const sky = useSky({ x: rest(f, 'day').x, y: f.H * 1.09, rise: 0, night: theme.dark ? 1 : 0 }, still);

  // ---- the sheet: one number, the page's lower edge
  const [size, setSize] = useState(TEXT.start);
  const [sheet, setSheet] = useState(false);
  const [studio, setStudio] = useState(asked('#studio'));
  const [which, setWhich] = useState<'text' | 'quiet'>('text');
  const [veil, setVeil] = useState(false);
  const lift = useLift(TEXT.height, still, setSheet);
  const { edge, full } = lift;
  const [place, setPlace] = useState<Place>(FROM_FIRST ? 'first' : 'day');
  const [waking, setWaking] = useState(FROM_FIRST);
  const placeUI = useSharedValue<Place>(FROM_FIRST ? 'first' : 'day');
  const [dim, setDim] = useState(true);
  const [finished, setFinished] = useState(false);
  const after1 = useSharedValue(false);
  const at = rest(f, finished ? 'after' : 'day');
  // The opening waits a moment, and the title may be measured in it.
  const atNow = useRef(at);
  atNow.current = at;
  const [top, setTop] = useState(0);
  const [answer, setAnswer] = useState('');
  const [verse, setVerse] = useState(0);
  // The last verse kept is the one carried out of the reading.
  const [kept, setKept] = useState<readonly number[]>([]);
  const mine = kept[kept.length - 1];
  const carried = mine ?? DAY.keep;
  const held = verseOf(carried);
  const own = answer.trim();
  // Today changes its line only at Amen, while it is out of sight.
  const [ahead, setAhead] = useState(false);
  const run = useRef(0);
  const later = useRef<ReturnType<typeof setTimeout>[]>([]);
  const after = useCallback((ms: number, go: () => void) => {
    const id = run.current;
    later.current.push(setTimeout(() => { if (run.current === id) go(); }, ms));
  }, []);
  const stop = useCallback(() => { run.current++; later.current.forEach(clearTimeout); later.current = []; }, []);
  const onKeep = useCallback((n: number, on: boolean) => {
    setKept((k) => (on ? [...k, n] : k.filter((v) => v !== n)));
  }, []);
  const spark = useRef<SparkHandle>(null);
  /** Whether the reading is under the stars. */
  const dusk = useSharedValue(false);
  // The sun takes on the kept verse's gold as the light goes into it, and carries it through the reading and the prayer. At Amen all of it goes into the day's lamp.
  const carrying = useRef(false);
  const gild = useCallback(() => { if (carrying.current) sky.to({ gold: 1 }, KEEP.warm); }, [sky]);
  useEffect(() => {
    carrying.current = mine !== undefined;
    if (!carrying.current) sky.to({ gold: 0 }, SHIFT.settle);
    else if (still) gild();
  }, [gild, mine, sky, still]);
  const onFly = useCallback((from: { x: number; y: number }) => {
    // They have read on, and the verse or the sun has gone from view.
    if (stayRef.current !== 'no' || dusk.value || from.y < f.top || from.y > f.H) { gild(); return; }
    spark.current?.fly(from);
    after(KEEP.fly - KEEP.early, () => { if (!carrying.current) return; sky.to({ bloom: KEEP.sun }, SHIFT.press); gild(); });
    after(KEEP.fly + KEEP.sunFor, () => sky.to({ bloom: 0 }, SHIFT.settle));
  }, [after, dusk, f.H, f.top, gild, sky]);
  useEffect(() => stop, [stop]);

  const title = useRef<WordsHandle>(null);
  const passage = useRef<WordsHandle>(null);
  const line = useRef<WordsHandle>(null);
  const promise = useRef<WordsHandle>(null);
  const question = useRef<WordsHandle>(null);
  const prayer = useRef<WordsHandle>(null);
  const done = useRef<WordsHandle>(null);
  const carry = useRef<WordsHandle>(null);
  const week = useRef<WeekHandle>(null);

  const scroller = useAnimatedRef<Animated.ScrollView>();
  const y = useSharedValue(0);
  const glide = useSharedValue(-1);
  const extras = [useSharedValue(0), useSharedValue(0)] as const;
  const dayOn = useSharedValue(FROM_FIRST ? 0 : 1);
  const finOn = useSharedValue(0);
  const backOn = useSharedValue(0);
  const amen = useSharedValue(0);
  const ownOn = useSharedValue(0);
  const askOn = useSharedValue(0);
  /** Staying with the prayer: whether the sun is keeping the time, and how far everything but the prayer has stepped away. */
  const away = useSharedValue(0);
  const hush = useSharedValue(0);
  const fromOn = useSharedValue(0);
  /** Open Duo: the kept verse stays on the page of sky until the reader goes back to Today. */
  const stay = useSharedValue(1);
  const marks = useSharedValue<Marks>(firstMarks(f.H));
  const mark = (k: keyof Marks, v: number) => { marks.modify((m) => { 'worklet'; m[k] = v; return m; }); };
  const spots = useSharedValue<number[]>([]);

  // ---- night falls after the psalm, and the reading ends in the morning
  const night = nightOf(theme);
  const headAt = HEAD[shape];
  /** The page's own change from night to morning, and how unhurried the sun still is. */
  const morning = useSharedValue(1);
  const slow = useSharedValue(0);
  const [dusky, setDusky] = useState(false);
  /** After the promise: 0 to 1 as its place in the book comes, and then what follows it. */
  const told = useSharedValue(1);
  /** Nothing travels for a screen reader or with reduced motion. An edge this tall is a fade. */
  const fades = still || spoken;
  const soft = f.H * (fades ? 4 : NIGHT.edge);
  const front = useDerivedValue(() => (f.H + soft * 0.6) * (1 - morning.value) - soft * 0.6 * morning.value, [f.H, soft]);
  /** The sky follows the light only past the night line. Before it the sun is still going down by itself. */
  const led = useSharedValue(0);
  useAnimatedReaction(() => y.value > marks.value.gap, (v, was) => { if (v !== was) led.value = withTiming(v ? 1 : 0, { duration: still ? REDUCED : FADE.short }); }, [still]);
  const skyFront = useDerivedValue(() => -soft + (front.value + soft) * led.value, [soft]);
  /** On a phone the page hides the sky, so the sun comes up the page itself, to its place at the top. */
  const sunY = useDerivedValue(() => Math.max(sky.drawn.value.y, front.value + f.H * NIGHT.ride.phone), [f.H]);
  const sunGold = useDerivedValue(() => sky.drawn.value.gold);
  const paperTop = useDerivedValue(() => marks.value.body + BODY_TOP - y.value);
  /** Where the night's lines are, told by the words themselves: a paragraph, or a verse and where it is from, inside a part of its own. */
  const rows = useSharedValue<Rows>([]);
  /** It climbs in an arc, up the clear margin beside the words, so it is seen all the way and never stands under one of them. */
  const climb = useDerivedValue(() => {
    if (f.kind !== 'phone' || fades || morning.value === 0 || morning.value === 1) return { x: sky.drawn.value.x, size: 1 };
    const last = rows.value[rows.value.length - 1];
    const margin = f.W - NIGHT.margin;
    const from = f.W * NIGHT.rises;
    const words = Math.min(f.H * NIGHT.clear, last ? paperTop.value + last.y + last.h + SPACE[10] : f.H);
    const out = ramp(f.H, words, sunY.value);
    // Home by its height, or by the end of the turn when the reader has gone on to the question.
    const home = Math.max(ramp(LID.phone.solid + SPACE[2], LID.phone.solid - SPACE[5], sunY.value), ramp(NIGHT.seat[0], NIGHT.seat[1], morning.value));
    const there = from + (margin - from) * out;
    return { x: there + (sky.drawn.value.x - there) * home, size: 1 - (1 - NIGHT.slim) * out * (1 - home) };
  }, [f.H, f.W, f.kind, fades]);
  const sunX = useDerivedValue(() => climb.value.x);
  const sunSize = useDerivedValue(() => climb.value.size);
  const dawn = useMemo(() => ({ front: skyFront, x: sunX, soft, ride: NIGHT.ride[f.kind === 'phone' ? 'phone' : 'duo'] }), [f.kind, skyFront, soft, sunX]);
  const climbs = useMemo(() => (f.kind === 'phone' && !fades ? { x: sunX, y: sunY, size: sunSize, gold: sunGold } : undefined), [f.kind, fades, sunGold, sunSize, sunX, sunY]);
  const day = morningOf(theme);
  const edgeOf = sunriseOf(theme);
  const turn = { night, day, edge: edgeOf, morning, front, soft };
  const parts = useRef<Record<string, { y: number; h: number }>>({});
  const row = (key: string) => (e: LayoutChangeEvent) => {
    const { y: at, height } = e.nativeEvent.layout;
    parts.current[key] = { y: at, h: height };
    const next: Rows = [];
    for (let i = 0; i < DAWN; i++) for (const k of ['', 'verse', 'from']) {
      const p = parts.current[`${i}${k}`];
      if (!p || (!k && !('text' in BODY[i]!))) continue;
      const line = k === 'from' ? p.h : face('read', k ? size + STEP.above : size - STEP.below, k ? LEADING.passage : LEADING.read).lineHeight! * PixelRatio.getFontScale();
      next.push({ y: p.y + (k ? parts.current[`${i}`]?.y ?? 0 : 0), h: p.h, line: p.h / Math.max(1, Math.round(p.h / line)) });
    }
    rows.value = next;
  };
  // A browser says nothing when a part only moves, as they do below text that grew, so there the page's length asks each one again.
  const remark = process.env.EXPO_OS !== 'web' ? undefined : () => {
    const at = (id: string) => (document.getElementById(id) as HTMLElement | null)?.offsetTop;
    for (const k of ['psalm', 'gap', 'body', 'ask', 'prayer'] as const) { const v = at(`mark-${k}`); if (v !== undefined) mark(k, v); }
    const dawn = at('mark-dawn');
    if (dawn !== undefined) mark('dawn', BODY_TOP + dawn);
    const last = document.getElementById('mark-prayer') as HTMLElement | null;
    if (last) mark('end', last.offsetTop + last.offsetHeight);
    const tops = PSALM.map((_, i) => at(`verse-${i}`));
    spots.modify((s) => { 'worklet'; tops.forEach((v, i) => { if (v !== undefined) s[i] = v + room.psalm; }); return s; });
  };
  const sunNow = (at: number) => { 'worklet'; return { ...sunAt(f, marks.value, at, after1.value, !dusk.value), hr: hour.sky, morn: at > marks.value.gap ? ramp(marks.value.gap, Math.max(marks.value.gap + 1, marks.value.body + marks.value.dawn - f.H * NIGHT.at), at) - (1 - NIGHT.keeps[theme.dark ? 'dark' : 'light']) * ramp(marks.value.ask - f.H * NIGHT.ownHour[0], marks.value.ask - f.H * NIGHT.ownHour[1], at) : 0 }; };
  /** They went back above the night without a morning. The promise is there again, for a jump straight past it. */
  const resets = useCallback(() => promise.current?.finish(), []);
  const dawns = useCallback((up: boolean) => {
    if (!up) { promise.current?.hide(); told.value = 0; return; }
    told.value = withDelay(still || spoken ? 0 : NIGHT.toldAt, withTiming(1, { duration: still ? REDUCED : NIGHT.told }));
    promise.current?.light({ delay: still || spoken ? 0 : NIGHT.wordsAt, ...READ.word });
    if (still) { feel.soft(); return; }
    feel.sunrise(NIGHT.sun * 0.6);
    sky.to({ bloom: NIGHT.bloom }, NIGHT.bloomIn);
    after(NIGHT.bloomFor, () => sky.to({ bloom: 0 }, NIGHT.bloomOut));
  }, [after, sky, still, told]);
  useAnimatedReaction(() => {
    const m = marks.value;
    // While a sheet is open the page is only changing its size. The hour is told again once it closes.
    if (edge.value > 0.5) return dusk.value;
    // By here the last of the psalm's page has gone from the top, and none of the next has come. The sky lets go of the light first.
    if (y.value < m.gap - headAt - HEAD.over) return led.value > 0 && dusk.value;
    return y.value + f.H * (dusk.value ? NIGHT.at : NIGHT.back) < m.body + m.dawn;
  }, (now) => {
    if (now === dusk.value) return;
    dusk.value = now;
    const page = y.value > marks.value.gap;
    if (now) scheduleOnRN(dawns, false);
    morning.value = page ? withTiming(now ? 0 : 1, { duration: still ? REDUCED : spoken ? FADE.slow : now ? NIGHT.down : NIGHT.page, easing: now ? IN_OUT : RISING }) : now ? 0 : 1;
    if (page) {
      const from = now ? NIGHT.sunset : 1;
      slow.value = withSequence(withTiming(from, { duration: 0 }), withTiming(0, { duration: NIGHT.slow * from }));
      if (!now) scheduleOnRN(dawns, true);
    } else if (!now) {
      told.value = 1;
      scheduleOnRN(resets);
    }
    scheduleOnRN(setDusky, now);
  }, [dawns, f.H, headAt, resets, spoken, still]);

  // ---- the sun follows the reading
  const hinge = useHingeAngle();
  const low = useSharedValue(false);
  useAnimatedReaction(() => hinge.value?.angle ?? null, (angle) => {
    const lift = f.kind !== 'open' || angle === null ? 1 : Math.max(0, Math.min(1, (angle - 14) / 152));
    sky.toUI({ lift }, TIME.hinge);
    // The sun clears the edge under the reader's hands.
    if (lift >= 0.98 && low.value) { low.value = false; scheduleOnRN(feel.soft); } else if (lift < 0.5) low.value = true;
  }, [f.kind, sky]);
  useAnimatedReaction(() => [y.value, marks.value.prayer, placeUI.value, dusk.value] as const, ([now, , where], was) => {
    if (where !== 'day' || !was || edge.value > 0 || away.value > 0) return;
    if (now === was[0] && where === was[2] && now === 0) return;
    // Back from the finish, the way home has already sent the sun and the hour, each in its own time.
    if (was[2] === 'fin' && now === 0) return;
    if (now < 0 || was[0] < 0) {
      // Pulled down, the sun comes with the hand and the day dims a little. Let go, it rises again.
      const at0 = rest(f, after1.value ? 'after' : 'day');
      const pull = Math.max(0, -now);
      sky.toUI({ x: at0.x, y: at0.y + pull * PULL.share, rise: 1 - PULL.dim * Math.min(1, pull / PULL.over) }, TIME.follow);
      return;
    }
    sky.toUI(sunNow(now), TIME.follow + (NIGHT.sun - TIME.follow) * slow.value);
  }, [f, hour.sky, sky, theme.dark]);
  // The sun stays put while the page is lifted, and catches up if a new text size moved the words.
  useAnimatedReaction(() => edge.value, (e, was) => {
    if (was === null || e === was || away.value > 0) return;
    if (e <= 0.5 && placeUI.value === 'day') sky.toUI(sunNow(y.value), LIFT.sun + (NIGHT.sun - LIFT.sun) * slow.value);
  }, [f, hour.sky, sky, theme.dark]);
  // A new text size moves every line, so the page is held at the verse, or the paragraph, being read.
  const pinned = useSharedValue({ body: false, i: 0, off: 0 });
  const pinAt = (body: boolean, i: number) => { 'worklet'; return body ? marks.value.body : marks.value.psalm + (spots.value[i] ?? 0); };
  // Read here as well, because a reaction does not follow what another function reads.
  useAnimatedReaction(() => { const m = marks.value; const s = spots.value; return m && s ? pinAt(pinned.value.body, pinned.value.i) : 0; }, (now, was) => {
    if (was === null || edge.value <= 1 || Math.abs(now - was) < 0.5) return;
    // From where the page was when the sheet opened, so many small changes never add up to a drift.
    scrollTo(scroller, 0, now + pinned.value.off, false);
  }, [scroller]);
  const openSheet = (to: 'text' | 'quiet') => {
    setWhich(to);
    setVeil(y.value > marks.value.ask - f.H * 0.3);
    scheduleOnUI((i: number, H: number) => {
      'worklet';
      const body = y.value > marks.value.body - H * 0.5;
      pinned.value = { body, i, off: y.value - pinAt(body, i) };
    }, verse, f.H);
    lift.open(to === 'text' ? TEXT.height : stayRef.current === 'no' ? QUIET_SHEET.height : QUIET_SHEET.playing);
  };

  // ---- tools step away while the reader reads on
  const tools = useSharedValue(0);
  useAnimatedReaction(() => y.value, (now, was) => {
    if (was === null || now === was) return;
    const reading = now > marks.value.psalm * 0.8 && now < marks.value.ask - f.H * 0.72;
    // They stay through the dawn, which has enough changing in it.
    const on = reading && (duo || now < was || glide.value >= 0 || (morning.value > 0 && morning.value < 1));
    if (on) { tools.value = withTiming(1, { duration: TOOLS.back }); return; }
    tools.value = reading ? withSequence(withTiming(0, { duration: TOOLS.away }), withDelay(TOOLS.pause, withTiming(1, { duration: TOOLS.back }))) : withTiming(0, { duration: TOOLS.away });
  }, [duo, f.H]);
  /** Gone as soon as the page lifts for a sheet. */
  const flat = useDerivedValue(() => Math.max(0, 1 - edge.value / 80));
  /** Only while it is on the reading's page. Before and after that the sky has it. */
  const climbing = useDerivedValue(() => sunY.value < marks.value.ask - y.value ? dayOn.value * flat.value * ramp(0, SPACE[5], sunY.value - paperTop.value) : 0);
  const atPrayer = useDerivedValue(() => ramp(marks.value.prayer - f.H * 0.3, marks.value.prayer - 30, y.value), [f.H]);
  const toolS = useAnimatedStyle(() => { const o = tools.value * dayOn.value * flat.value; return { opacity: o, pointerEvents: o > 0.5 ? 'auto' : 'none', transform: [{ translateY: still ? 0 : (1 - tools.value) * 12 }] }; });
  // Music is at hand while reading, and again at the prayer, level with Amen.
  const musicS = useAnimatedStyle(() => {
    const there = atPrayer.value * (1 - hush.value);
    const near = Math.max(tools.value, there);
    const o = near * (1 - amen.value) * dayOn.value * flat.value;
    return { opacity: o, pointerEvents: o > 0.5 ? 'auto' : 'none', transform: [{ translateY: (still ? 0 : (1 - near) * 12) - (duo ? 0 : 23 * there) }] };
  });

  const passed = useRef(false);
  // On the finish the sun stays clear of the verse: a long one, or larger text, sends it higher.
  const [verseTop, setVerseTop] = useState(0);
  const finShift = f.kind === 'open' || !verseTop ? 0 : Math.min(0, verseTop - AMEN.clear - rest(f, 'fin').y, verseTop - AMEN.lamps - spot(f, 1).y);
  // The versions are read over a clear sky, with the sun just out of it.
  useEffect(() => { if (studio) sky.to({ x: f.W / 2, y: -SPACE[10], rise: 1, bloom: 0, hr: 0, morn: 0 }, HOME.sky); }, [f.W, sky, studio]);
  /** At today's place on its way, then a little past it, once the day's lamp has been left there. */
  const finNow = useRef({ f, shift: finShift });
  finNow.current = { f, shift: finShift };
  const finSun = () => { const now = finNow.current; const to = rest(now.f, passed.current ? 'done' : 'fin'); return { ...to, y: to.y + now.shift }; };
  useEffect(() => { sky.to(place !== 'fin' ? { night: theme.dark ? 1 : 0 } : { ...finSun(), night: theme.dark ? 1 : 0 }, SHIFT.turn); }, [theme.dark, f.kind, f.W, f.H, place, sky, verseTop]); // eslint-disable-line
  useEffect(() => { if (place === 'day' && !studio && !firstRun.current && stayRef.current === 'no') scheduleOnUI(() => { 'worklet'; sky.toUI(sunNow(Math.max(0, y.value)), SHIFT.turn); }); }, [f.kind, f.W, f.H, f.up, hour.sky, theme.dark]); // eslint-disable-line

  const from = useSharedValue(1e6);
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => { y.value = e.contentOffset.y; },
    onBeginDrag: (e) => { cancelAnimation(glide); glide.value = -1; from.value = e.contentOffset.y; },
    onMomentumEnd: (e) => {
      const page = marks.value.psalm - band;
      if (from.value < page * 0.6 && Math.abs(e.contentOffset.y - page) < 2) scheduleOnRN(feel.land);
      from.value = 1e6;
    },
  });
  useAnimatedReaction(() => glide.value, (to) => { if (to >= 0) scrollTo(scroller, 0, to, false); }, [scroller]);

  // ---- words light when they come into view, once
  const seen = useRef(new Set<string>());
  const [praying, setPraying] = useState(false);
  const reach = useCallback((k: 'line' | 'question' | 'prayer') => {
    if (seen.current.has(k)) return;
    seen.current.add(k);
    if (k === 'prayer') setPraying(true);
    if (k === 'question') askOn.value = still ? withTiming(1, { duration: REDUCED }) : withDelay(ASK.delay, withTiming(1, { duration: ASK.ms, easing: OUT }));
    if (k === 'prayer') ownOn.value = withTiming(1, { duration: still ? REDUCED : OWN.ms, easing: OUT });
    ({ line, question, prayer })[k].current?.light(READ.word);
  }, [askOn, ownOn, still]);
  useAnimatedReaction(() => { const v = y.value + f.H * 0.62; const m = marks.value; return (v > m.gap + m.gapH * 0.4 ? 1 : 0) + (v > m.ask + m.askH * 0.28 - f.H * 0.22 ? 1 : 0) + (v > m.prayer + f.H * 0.5 ? 1 : 0); }, (n, was) => {
    if (n === was || y.value <= 0) return;
    if (n > 0) scheduleOnRN(reach, 'line');
    if (n > 1) scheduleOnRN(reach, 'question');
    if (n > 2) scheduleOnRN(reach, 'prayer');
  }, [f.H, reach]);
  useAnimatedReaction(() => { const mid = y.value + f.H * 0.39 - marks.value.psalm; let c = 0; spots.value.forEach((s, i) => { if (s <= mid) c = i; }); return c; }, (c, was) => { if (c !== was) scheduleOnRN(setVerse, c); }, [f.H]);

  // ---- opening
  const firstRun = useRef(true);
  const show = useCallback((delay: number, per: number) => {
    title.current?.light({ delay, per, sun: at });
    passage.current?.light({ delay: delay + OPEN.between, per, sun: at });
    extras.forEach((e, i) => { e.value = 0; e.value = still ? withTiming(1, { duration: REDUCED }) : withDelay(delay + OPEN.extrasAfter[i]!, withTiming(1, { duration: FADE.slow, easing: OUT })); });
  }, [at.x, at.y, still]); // eslint-disable-line
  /** The sun comes up over Today: from below the edge, or from wherever the first morning left it. */
  const open = useCallback((below: boolean) => {
    stop();
    setDim(true);
    if (below) sky.set({ ...at, hr: hour.sky, morn: 0, y: f.H * 1.09, rise: 0, bloom: 0 });
    after(still || !below ? 0 : OPEN.wait, () => { sky.to({ ...atNow.current, hr: hour.sky, morn: 0, rise: 1 }, OPEN.rise); sky.to({ bloom: still ? 0 : OPEN.bloom }, OPEN.bloomIn); });
    after(still ? 0 : OPEN.dayAt, () => { setDim(false); sky.to({ bloom: 0 }, OPEN.bloomOut); });
    if (still) feel.soft(); else after(OPEN.wait, () => feel.sunrise((OPEN.settles - OPEN.wait) / 1000));
    show(still ? 0 : below ? OPEN.wait + OPEN.wordsAt : FIRST_LIGHT.wordsAfter, OPEN.per);
  }, [after, at.x, at.y, f.H, hour.sky, show, sky, still, stop]); // eslint-disable-line
  // Back from the versions, everything is mounted anew, so the day starts again from the top.
  const wasStudio = useRef(studio);
  useEffect(() => {
    if (wasStudio.current === studio) return;
    wasStudio.current = studio;
    if (studio) { stop(); return; }
    y.value = 0;
    seen.current.clear();
    askOn.value = 0;
    setPraying(false);
    setKept([]);
    open(true);
  }, [askOn, open, stop, studio, y]);
  useEffect(() => { if (!firstRun.current) return; const t = setTimeout(() => { firstRun.current = false; if (studio) return; if (placeUI.value === 'first') sky.set({ ...firstSun(f), hr: hour.sky, morn: 0, rise: 0, bloom: 0 }); else open(true); }, OPEN.first); return () => clearTimeout(t); }, [open]); // eslint-disable-line
  const wake = () => {
    setPlace('day');
    placeUI.value = 'day';
    dayOn.value = 1;
    open(false);
    after(FIRST_LIGHT.gone, () => setWaking(false));
  };
  const toFirst = () => {
    stop();
    feel.soft();
    dayOn.value = withTiming(0, { duration: still ? REDUCED : HOME.leave });
    placeUI.value = 'first';
    setPlace('first');
    sky.to({ ...firstSun(f), hr: hour.sky, morn: 0, rise: 0, bloom: 0 }, FIRST_LIGHT.back);
    after(still ? REDUCED : HOME.leave, () => { title.current?.hide(); passage.current?.hide(); setDim(true); setWaking(true); });
  };

  // ---- reading on
  const go = (to: () => number, ms: number, then?: () => void) => {
    const start = (reduced: boolean) => {
      'worklet';
      const end = Math.max(0, to());
      cancelAnimation(glide);
      if (reduced) { glide.value = -1; scrollTo(scroller, 0, end, false); return; }
      glide.value = y.value;
      glide.value = withTiming(end, { duration: ms, easing: GLIDE }, (ok) => { 'worklet'; if (ok) { glide.value = -1; /* On a slow phone the last step can be a long one, and nobody else takes it. */ scrollTo(scroller, 0, end, false); if (then) scheduleOnRN(then); } });
    };
    scheduleOnUI(start, still);
  };
  const begin = () => go(() => { 'worklet'; return marks.value.psalm - band; }, READ.begin, feel.land);
  const skip = () => go(() => { 'worklet'; return marks.value.gap - 40; }, READ.skip);
  const pray = () => { Keyboard.dismiss(); go(() => { 'worklet'; return marks.value.prayer; }, READ.pray); };

  /** A low screen's keyboard would cover the button under the line, so the page comes up until it is clear. */
  const [keys, setKeys] = useState(0);
  const [under, setUnder] = useState(0);
  useEffect(() => { const on = Keyboard.addListener('keyboardDidShow', (e) => setKeys(e.endCoordinates.height)); const off = Keyboard.addListener('keyboardDidHide', () => setKeys(0)); return () => { on.remove(); off.remove(); }; }, []);
  useEffect(() => { if (keys && under) go(() => { 'worklet'; return Math.max(y.value, marks.value.ask + under + SPACE[4] - (f.H - keys)); }, ASK.clear); }, [f.H, keys, under]); // eslint-disable-line

  // ---- staying with the prayer: the sun keeps the time
  const [minutes, setMinutes] = useState(QUIET.start);
  const [staying, setStaying] = useState<Staying>('no');
  const [shown, setShown] = useState(false);
  const [left, setLeft] = useState(0);
  const stayRef = useRef<Staying>('no');
  /** A finger is on Amen, so nothing else moves the light or takes the button away. */
  const holds = useRef(false);
  /** Everything but the prayer has stepped away. With a screen reader, or a sheet open, it stays. */
  const bare = staying === 'on' && !shown && !spoken && !sheet;
  const ends = () => { 'worklet'; return Math.max(0, marks.value.end - f.H); };
  const becomes = (s: Staying) => { stayRef.current = s; setStaying(s); };
  const stayNow = () => {
    becomes('on');
    setLeft(minutes);
    setShown(false);
    feel.land();
    away.value = withTiming(1, { duration: still ? REDUCED : QUIET.hush });
    sky.to({ ...quietSun(f, 0), bloom: 0 }, QUIET.down);
    go(ends, QUIET.out);
    AccessibilityInfo.announceForAccessibility(QUIET_WORDS.began(minutes));
  };
  /** Back to an ordinary prayer. `sun` puts the light back where the reading has it. */
  const leaveQuiet = useCallback((sun: boolean) => {
    if (stayRef.current === 'no') return;
    becomes('no');
    setShown(false);
    away.value = withTiming(0, { duration: still ? REDUCED : QUIET.show });
    if (sun) { sky.to({ bloom: 0 }, SHIFT.turn); scheduleOnUI(() => { 'worklet'; sky.toUI(sunNow(y.value), SHIFT.settle); }); }
  }, [after1, away, dusk, f, marks, sky, still, theme.dark, y]); // eslint-disable-line
  useEffect(() => { hush.value = withTiming(bare ? 1 : 0, { duration: still ? REDUCED : bare ? QUIET.hush : staying === 'up' ? QUIET.amen : QUIET.show, easing: IN_OUT }); }, [bare, hush, staying, still]);
  useEffect(() => { if (!shown || spoken || sheet || staying !== 'on') return; let t: ReturnType<typeof setTimeout>; const hide = () => { if (holds.current) t = setTimeout(hide, QUIET.shown); else setShown(false); }; t = setTimeout(hide, QUIET.shown); return () => clearTimeout(t); }, [sheet, shown, spoken, staying]);
  // Read from the clock, so a phone put to sleep comes back to the right time.
  useEffect(() => {
    if (staying !== 'on') return;
    const began = Date.now();
    const length = minutes * 60000;
    void activateKeepAwakeAsync('quiet').catch(() => undefined);
    const tick = setInterval(() => {
      const gone = Date.now() - began;
      const p = Math.min(1, gone / length);
      // It goes down before it comes up.
      if (gone > QUIET.down * 1000 * QUIET.joins && !holds.current) sky.to({ ...quietSun(finNow.current.f, p), bloom: QUIET.bloom * p }, QUIET.follow);
      const more = length - gone;
      setLeft(more < 59000 ? 0 : Math.ceil(more / 60000));
      if (p < 1) return;
      clearInterval(tick);
      becomes('up');
      feel.sunrise(1.1);
      AccessibilityInfo.announceForAccessibility(QUIET_WORDS.passed(minutes));
      music.bell();
    }, QUIET.tick);
    return () => { clearInterval(tick); void deactivateKeepAwake('quiet').catch(() => undefined); };
  }, [staying]); // eslint-disable-line
  // A fold keeps the prayer in place, and the sun goes to its spot on the new screen.
  const adrift = useSharedValue(false);
  const settling = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const settle = useRef(() => {});
  settle.current = () => {
    if (stayRef.current === 'no') { adrift.value = false; return; }
    go(ends, QUIET.over);
    // Only once the prayer is back in place can a scroll mean the reader is leaving.
    settling.current = setTimeout(() => { adrift.value = false; }, QUIET.settled);
    if (stayRef.current === 'up') sky.to(quietSun(f, 1), SHIFT.turn);
  };
  const resettle = useCallback(() => { clearTimeout(settling.current); settling.current = setTimeout(() => settle.current(), QUIET.wrap); }, []);
  useEffect(() => { if (stayRef.current !== 'no') { adrift.value = true; resettle(); } }, [f.kind, f.W, f.H]); // eslint-disable-line
  useEffect(() => () => clearTimeout(settling.current), []);
  // Lines that wrap anew move the prayer too, and that isn't the reader leaving.
  useAnimatedReaction(() => marks.value.end - f.H, (now, was) => { if (was !== null && now !== was && away.value > 0) { adrift.value = true; scheduleOnRN(resettle); } }, [f.H, resettle]);
  // Reading on, or back, is a way out too.
  useAnimatedReaction(() => away.value > 0.9 && !adrift.value && glide.value < 0 && y.value < marks.value.end - f.H - QUIET.leave, (out, was) => { if (out && !was) scheduleOnRN(leaveQuiet, true); }, [f.H, leaveQuiet]);

  // ---- Amen: the button gives its light to the sky
  const holding = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const drawing = useRef(false);
  /** A finger on gold draws light into the sky. Held on Amen, it goes on drawing it, and letting go is the Amen. */
  const gather = (down: boolean, more = false) => {
    clearTimeout(holding.current);
    holds.current = down && more;
    if (!down && drawing.current) { drawing.current = false; if (placeUI.value === 'day') feel.stop(); }
    if (still || placeUI.value !== 'day') return;
    const quiet = stayRef.current === 'up' ? QUIET.bloom : 0;
    sky.to({ bloom: quiet + (down ? PRESS.hold : 0) }, down ? SHIFT.press : SHIFT.ease);
    if (down && more) holding.current = setTimeout(() => { drawing.current = true; sky.to({ bloom: PRESS.held }, PRESS.gather); feel.gather(PRESS.gather); }, PRESS.after);
  };
  useEffect(() => () => clearTimeout(holding.current), []);
  const button = useRef<View>(null);
  const sayAmen = () => {
    const stayed = stayRef.current !== 'no';
    stop();
    leaveQuiet(false);
    clearTimeout(settling.current);
    adrift.value = false;
    glide.value = -1;
    setPlace('fin');
    setAhead(true);
    placeUI.value = 'fin';
    feel.amen(still ? 0.05 : AMEN.dayAt / 1000);
    prayer.current?.leave();
    ownOn.value = withTiming(0, { duration: still ? REDUCED : AMEN.button });
    passed.current = false;
    const dawn = finSun();
    button.current?.measureInWindow((_x, top) => {
      if (!still && !duo && !stayed) sky.set({ x: f.W / 2, y: Math.min(f.H * 1.05, top + 27) });
      sky.to({ bloom: still ? 0 : AMEN.bloom }, AMEN.bloomIn);
    });
    amen.value = withTiming(1, { duration: still ? REDUCED : AMEN.button, easing: OUT });
    sky.to({ hr: hour.sky, morn: 0 }, AMEN.settle);
    after(still ? 0 : AMEN.sunAt, () => sky.to({ ...finSun(), gold: 1 }, AMEN.sun));
    after(still ? 0 : AMEN.dayAt, () => {
      dayOn.value = withTiming(0, { duration: REDUCED });
      finOn.value = 1;
      sky.to({ bloom: still ? 0 : AMEN.rest }, AMEN.settle);
      done.current?.light({ ...(facing ? AMEN.dayOpen : AMEN.day), sun: dawn });
      carry.current?.light({ ...AMEN.verse, sun: dawn });
      after(still ? 0 : AMEN.kindleAt, () => { passed.current = true; week.current?.kindle(); after(still ? 0 : AMEN.kindle.leaves, () => sky.to(finSun(), AMEN.on)); after(still ? 0 : AMEN.sendAt, () => sky.send(finSun())); });
      fromOn.value = still ? withTiming(1, { duration: REDUCED }) : withDelay(OWN.fromAt, withTiming(1, { duration: OWN.fromMs, easing: OUT }));
      backOn.value = still ? withTiming(1, { duration: REDUCED }) : withDelay(AMEN.backAt, withTiming(1, { duration: FADE.long, easing: OUT }));
      AccessibilityInfo.announceForAccessibility(`${DAY.done} ${held.text}`);
    });
  };
  const finishNow = () => {
    if (place !== 'fin' || backOn.value === 1) return;
    stop();
    dayOn.value = 0;
    finOn.value = 1;
    passed.current = true;
    sky.to({ ...finSun(), gold: 1, bloom: AMEN.rest }, SHIFT.quick);
    sky.to({ hr: hour.sky, morn: 0 }, AMEN.settle);
    done.current?.finish();
    carry.current?.finish();
    week.current?.finish();
    fromOn.value = 1;
    backOn.value = 1;
    stay.value = 1;
  };
  const home = () => {
    // A tap where the way back will be, before it can be seen, only brings the rest of the finish.
    if (backOn.value < 0.5) { finishNow(); return; }
    stop();
    music.fade();
    finOn.value = withTiming(0, { duration: still ? REDUCED : HOME.leave, easing: IN_OUT });
    stay.value = withTiming(0, { duration: still ? REDUCED : HOME.leave, easing: IN_OUT });
    after(still ? REDUCED : HOME.leave, () => {
      setPlace('day');
      setFinished(true);
      after1.value = true;
      done.current?.hide(); carry.current?.hide();
      backOn.value = 0; amen.value = 0; ownOn.value = 0; askOn.value = 0; fromOn.value = 0;
      seen.current.clear();
      setPraying(false);
      line.current?.hide(); promise.current?.hide(); question.current?.hide(); prayer.current?.hide();
      title.current?.hide(); passage.current?.hide();
      scheduleOnUI(() => { 'worklet'; scrollTo(scroller, 0, 0, false); y.value = 0; stay.value = 1; placeUI.value = 'day'; });
      dayOn.value = 1;
      sky.to({ ...rest(f, 'after'), gold: mine === undefined ? 0 : 1, rise: 1, bloom: still ? 0 : HOME.bloom }, SHIFT.settle);
      // The hour comes back as slowly as after Amen, even when the reader leaves at once.
      sky.to({ hr: hour.sky, morn: 0 }, AMEN.settle);
      show(0, 2.6);
    });
  };

  // ---- what moves with the scroll
  const drawn = sky.drawn;
  const lifted = useDerivedValue(() => (f.kind === 'open' ? ramp(0.22, 0.58, drawn.value.lift) : 1), [f.kind]);
  const liftedLeft = useDerivedValue(() => (f.kind === 'open' ? ramp(0.4, 0.7, drawn.value.lift) * ramp(0.55, 0.95, drawn.value.rise) : 0), [f.kind]);
  // The week is there on Today and on the finish, and steps away for the reading.
  const high = useDerivedValue<number>(() => (finOn.value > 0 ? 1 : 0));
  const weekOn = useDerivedValue(() => Math.max(extras[0].value * (1 - ramp(0.04, 0.3, y.value / f.H)) * dayOn.value, finOn.value) * (f.kind === 'open' ? liftedLeft.value : 1), [f.H, f.kind]);
  const dayS = useAnimatedStyle(() => ({ opacity: dayOn.value * lifted.value }));
  const finS = useAnimatedStyle(() => ({ opacity: finOn.value * lifted.value }));
  const fade = FOOT[shape];
  const lid = LID[shape];
  const roof = Math.min(f.H * 0.14, lid.solid);
  // The fade rides the page's lower edge as it lifts, so no line of words is cut through.
  const risen = useDerivedValue(() => edge.value - LIFT.shift * Math.min(edge.value, full.value));
  const footOn = useSharedValue(0);
  useAnimatedReaction(() => {
    const low = y.value + f.H - 10 - risen.value;
    const m = marks.value;
    return (low > m.psalm + 110 && low < m.gap - 150) || (low > m.body + 40 && low < m.ask - 150);
  }, (inside, was) => { if (inside !== was) footOn.value = withTiming(inside ? 1 : 0, { duration: FADE.short }); }, [f.H]);
  /** Where the paper of the page on the screen starts. One has gone, and the next not yet come, when it changes from the one to the other. */
  const pageTop = useDerivedValue(() => (y.value < marks.value.gap - f.H * 0.5 ? marks.value.psalm + room.psalm - y.value : paperTop.value), [f.H, room.psalm]);
  // It comes up with the page, and never stands on the sky before it.
  const foot = useAnimatedStyle(() => ({ opacity: footOn.value, transform: [{ translateY: Math.max(0, pageTop.value - f.H + fade.height) + (duo || still ? 0 : (1 - tools.value) * TOOLS.room) - risen.value + (fade.solid - 30) * Math.min(1, edge.value / 60) }] }));
  /** Open, the page has gone before the question comes, so neither stands beside the other's half. */
  const leaves = useDerivedValue(() => (f.kind !== 'open' ? 1 : 1 - ramp(marks.value.ask - f.H * 0.76, marks.value.ask - f.H * 0.56, y.value)), [f.H, f.kind]);
  const askS = useAnimatedStyle(() => ({ opacity: Math.max(spoken ? LEAST : 0, askOn.value), pointerEvents: askOn.value > 0.5 || spoken ? 'auto' as const : 'none' as const }), [spoken]);
  const bodyS = useAnimatedStyle(() => ({ opacity: Math.max(spoken ? LEAST : 0, leaves.value) }), [spoken]);
  const closed = f.kind === 'closed';
  /** Closed, only what stands beside the paper, from its top down, and never beside a lifted one. */
  const psalmSide = useDerivedValue(() => dayOn.value * flat.value * ramp(marks.value.psalm - f.H, marks.value.psalm - f.H * 0.9, y.value), [f.H]);
  const bodySide = useDerivedValue(() => dayOn.value * flat.value * ramp(marks.value.body - f.H, marks.value.body - f.H * 0.9, y.value), [f.H]);
  const lightPsalm = useDerivedValue(() => dayOn.value * ramp(marks.value.psalm - f.H * 0.8, marks.value.psalm - f.H * 0.3, y.value) * (1 - ramp(marks.value.gap - f.H * 0.34, marks.value.gap - f.H * 0.1, y.value)), [f.H]);
  const lightBody = useDerivedValue(() => dayOn.value * ramp(marks.value.body - f.H * 0.95, marks.value.body - f.H * 0.6, y.value) * leaves.value, [f.H]);
  // Night comes to Today, never in the middle of a reading.
  const takeHour = useCallback(() => setLate(hour.late), [hour.late]);
  useEffect(() => { if (y.value < f.H * 0.3) takeHour(); }, [takeHour]); // eslint-disable-line
  useAnimatedReaction(() => y.value < f.H * 0.3, (top, was) => { if (top && was === false) scheduleOnRN(takeHour); }, [f.H, takeHour]);
  const facing = f.kind === 'open';
  /** The psalm's own ends are always the theme's. Only the reading's change with the light. */
  const [reads, setReads] = useState(false);
  useAnimatedReaction(() => y.value > marks.value.gap, (v, was) => { if (v !== was) scheduleOnRN(setReads, v); });
  const thins = reads ? turn : { ...turn, night: theme, day: theme };
  /** The reading in one theme. The night's copy ends where the promise begins, which only the morning tells. */
  const reading = (t: Theme, dark: boolean) => (dark ? BODY.slice(0, DAWN) : BODY).map((b, i) => {
    if ('text' in b) return <Told key={i} onLayout={dark || i > DAWN ? undefined : row(`${i}`)} told={i > DAWN ? told : undefined} comes={TOLD.after} spoken={spoken} style={[styles.read, face('read', size - STEP.below, LEADING.read), { color: t.ink }]}>{b.text}</Told>;
    return (
      <View key={i} style={styles.inside} nativeID={b.dawn ? 'mark-dawn' : undefined} onLayout={b.dawn ? (e) => mark('dawn', BODY_TOP + e.nativeEvent.layout.y) : dark ? undefined : row(`${i}`)}>
        {b.dawn
          ? <Words ref={promise} shown={!dusky} text={b.verse} size={size + STEP.above} role="read" leading={LEADING.passage} align="left" cap={0} color={t.ink} {...share} />
          : <Text onLayout={dark ? undefined : row(`${i}verse`)} style={[face('read', size + STEP.above, LEADING.passage), { color: t.ink }]}>{scripture(b.verse, size + STEP.above)}</Text>}
        <Told onLayout={dark || b.dawn ? undefined : row(`${i}from`)} told={b.dawn ? told : undefined} comes={TOLD.from} spoken={spoken} style={[styles.from, { color: b.dawn ? t.accent : t.ink }]}>{b.from}</Told>
      </View>
    );
  });
  /** Open, everything on the page starts at the same edge as the reading, as the words on the other page do at theirs. */
  const edgeAt = room.read.paddingLeft;
  const flush = facing ? { alignItems: 'flex-start' as const, paddingLeft: edgeAt, paddingRight: 0 } : null;
  const align = facing ? 'left' as const : 'center' as const;
  const across = f.page.w - (facing ? edgeAt : SPACE[12]);
  const mid = f.page.x + (facing ? edgeAt + TOUCH.button * 2 : f.page.w / 2);
  const lit = useDerivedValue(() => {
    const late = y.value > marks.value.gap, next = late ? marks.value.ask : marks.value.gap;
    return {
      late,
      night: morning.value === 1 ? 0 : closed ? bodySide.value : lightBody.value * PAGE.light.night * (1 - ramp(NIGHT.lifts[0], NIGHT.lifts[1], morning.value)),
      day: Math.max(closed ? (late ? 0 : psalmSide.value) : lightPsalm.value, (closed ? bodySide.value : lightBody.value) * ramp(0.5, 1, morning.value)),
      top: closed ? Math.max(MELT, late ? paperTop.value : marks.value.psalm + room.psalm - y.value) : 0,
      ends: closed ? [next - y.value - TAIL, next - y.value, tailOf(next, y.value, roof)] : NO_END,
    };
  }, [closed, room.psalm, roof]);
  const leaf = useMemo(() => (facing || closed ? { from: closed ? f.page.w + PAGE.light.side : f.page.x - PAGE.light.before, to: closed ? f.page.w : f.page.x - PAGE.light.before + PAGE.light.wide, night: light3(night.paper), day: light3(theme.paper), late: light3(day.paper), plum: light3(edgeOf.skyPlum), rose: light3(edgeOf.skyRose), by: lit } : undefined), [closed, f.page.w, f.page.x, day, edgeOf, facing, lit, night, theme]);
  /** Open, it has gone before the promise stands on the other page, whose small line needs the dark. */
  const warmS = useAnimatedStyle(() => ({ opacity: dayOn.value * flat.value * morning.value * ramp(marks.value.body - f.H * 0.95, marks.value.body - f.H * 0.6, y.value) * (1 - ramp(marks.value.ask - f.H * (facing ? 1.25 : 0.95), marks.value.ask - f.H * (facing ? 0.95 : 0.6), y.value)) }), [f.H, facing]);
  const read = useDerivedValue(() => Math.max(lightPsalm.value, lightBody.value));
  const melt = useMemo(() => ({ from: PAGE.melt.from, to: PAGE.melt.to, amount: read, foot: { tall: PAGE.melt.foot, edge } }), [edge, read]);
  // Words are gone before the page thins into the sky above it.
  const head = useAnimatedStyle(() => {
    const t = y.value + headAt;
    const m = marks.value;
    // Read straight from the scroll, so it never trails behind the page as a band across the sky.
    const psalm = ramp(m.psalm - band + 8, m.psalm - band + 40, y.value) * (1 - ramp(m.gap - HEAD.over - 60, m.gap - HEAD.over, t));
    const body = ramp(m.body + 50, m.body + 96, t) * (1 - ramp(m.ask - HEAD.over - 60, m.ask - HEAD.over, t));
    return { opacity: Math.max(psalm, body) };
  });
  // The line belongs to the night, and goes with it when the reader turns back.
  const lineS = useAnimatedStyle(() => ({ opacity: Math.max(spoken ? LEAST : 0, ramp(marks.value.gap - f.H * 0.6, marks.value.gap - f.H * 0.34, y.value)) }), [f.H, spoken]);
  const lineLeft = useAnimatedStyle(() => ({ opacity: lifted.value * dayOn.value * ramp(marks.value.gap - f.H * 0.6, marks.value.gap - f.H * 0.34, y.value) * (y.value > marks.value.gap ? 1 - ramp(0, 0.3, morning.value) : 1) * (1 - ramp(marks.value.body + marks.value.dawn - f.H * (NIGHT.at + 0.3), marks.value.body + marks.value.dawn - f.H * (NIGHT.at + 0.08), y.value)) }), [f.H]);
  // What is left of a page is gone by the time its solid part has left the screen, so no strip of it stays on the sky.
  // Closed, the sky draws the tail along with the paper's side, so the two can't part. A lifted page takes its own up with it.
  const tailS = useAnimatedStyle(() => ({ opacity: tailOf(marks.value.gap, y.value, roof) * (closed ? 1 - flat.value : 1) }), [closed, roof]);
  const endS = useAnimatedStyle(() => ({ opacity: tailOf(marks.value.ask, y.value, roof) * (closed ? 1 - flat.value : 1) }), [closed, roof]);
  const cover = useDerivedValue(() => Math.max(0, Math.min(1, (y.value - f.H * 0.5) / (f.H * 0.3))) * dayOn.value, [f.H]);
  const [meter, setMeter] = useState(false);

  const topBand = useMemo(() => (duo ? { from: 6, to: MELT, amount: cover } : { from: 84, to: 126, amount: cover }), [cover, duo]);
  /** On a phone the page's strip takes the sun along when a sheet lifts the page. Lower down, as in quiet time, only the sky has it. */
  const sunStays = useDerivedValue(() => 1 - (1 - flat.value) * cover.value * (1 - ramp(topBand.to, topBand.to + SPACE[10], sky.drawn.value.y)), [topBand]);
  // On a phone, paper from edge to edge with the band above it hides the sky, so it rests.
  const covered = useDerivedValue(() => {
    // While night gives way to morning the page is thin, and the dawn shows through it.
    if (duo || edge.value > 0 || dayOn.value < 1 || cover.value < 1 || (morning.value > 0 && morning.value < 1)) return false;
    const m = marks.value;
    const over = (top: number, foot: number) => y.value >= top - topBand.from && y.value + f.H <= foot - TAIL;
    return over(m.psalm + room.psalm, m.gap) || over(m.body + BODY_TOP, m.ask);
  }, [duo, f.H, room.psalm, topBand.from]);
  const amenS = useAnimatedStyle(() => ({ opacity: (1 - amen.value) * (1 - hush.value) * flat.value, transform: [{ scale: still ? 1 : 1 + (AMEN.buttonScale - 1) * amen.value }] }));
  // On a short screen the prayer rises a little more than its page, clear of the edge below it.
  const clearS = useAnimatedStyle(() => ({ transform: [{ translateY: duo ? -0.17 * edge.value : 0 }] }));
  const stayS = useAnimatedStyle(() => ({ opacity: atPrayer.value * (1 - amen.value) * (1 - away.value) * flat.value }));
  const ownS = useAnimatedStyle(() => ({ opacity: ownOn.value, transform: [{ translateY: still ? 0 : (1 - ownOn.value) * OWN.rise }] }));
  const fromS = useAnimatedStyle(() => ({ opacity: fromOn.value }));
  const backS = useAnimatedStyle(() => ({ opacity: backOn.value }));
  const weekday = useAnimatedStyle(() => ({ opacity: extras[0].value, transform: [{ translateY: still ? 0 : (1 - extras[0].value) * 10 }] }));
  const beginS = useAnimatedStyle(() => ({ opacity: extras[1].value, transform: [{ translateY: still ? 0 : (1 - extras[1].value) * 10 }] }));

  const dark = theme.dark || dusky || place === 'first' || (dim && !still);
  const [toolsDusky, setToolsDusky] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setToolsDusky(dusky), dusky ? 0 : NIGHT.toolsAt);
    return () => clearTimeout(t);
  }, [dusky]);
  const near = toolsDusky ? night : theme;
  const pad = room.verse;
  const paper = [theme.paper0, theme.paper] as const;
  const W = f.page.w;
  // Open, the paper runs to the outer edge like the page of a book. The words keep their measure.
  /** Open, the page has a phone's width, and the question is what the reader is here for. */
  const askSize = SIZE.title.ask[f.kind === 'closed' ? 'duo' : 'phone'];
  const bleed = f.kind === 'open' ? f.strip : 0;
  const off = { marginRight: bleed };
  const sheetPad = { paddingRight: pad.paddingRight + bleed };
  const share = { theme, sky, still };

  if (studio) return (
    <View style={[styles.fill, { backgroundColor: theme.behind }]}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <Sky sky={sky} width={f.W} height={f.H} />
      <Studio f={f} theme={theme} sky={sky} still={still} onClose={() => setStudio(false)} />
    </View>
  );

  return (
    <View style={[styles.fill, { backgroundColor: dark ? night.behind : theme.behind }]}>
      <StatusBar style={dark ? 'light' : 'dark'} hidden={bare} animated />
      <Sky sky={sky} width={f.W} height={f.H} covered={covered} leaf={leaf} dawn={dawn} sun={f.kind === 'phone' ? sunStays : undefined} />
      <Week ref={week} f={f} theme={theme} still={still} count={DAY.of} today={DAY.number} finished={finished || place === 'fin'} high={high} shift={finShift} shown={weekOn} />
      {f.kind === 'open' ? <Beside told={told} f={f} on={liftedLeft} y={y} marks={marks} verse={verse} place={place} kept={mine} carried={carried} stay={stay} away={away} theme={theme} sky={sky} still={still} /> : null}
      {/* Open, the line of the night has the page of sky to itself, and stays beside the reading until the sun is up. */}
      {f.kind === 'open' ? <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.low, { bottom: SPACE[12] }, lineLeft]}><Words ref={line} text={DAY.line} size={SIZE.title.hero.phone} align="left" shown={seen.current.has('line')} color={night.ink} within={f.W / 2 - 96} {...share} /></Animated.View> : null}

      <Animated.View style={[styles.page, { left: f.page.x, width: W + bleed }, dayS]} pointerEvents={place === 'day' ? 'auto' : 'none'} accessibilityElementsHidden={place !== 'day'} importantForAccessibility={place === 'day' ? 'auto' : 'no-hide-descendants'}>
        {which === 'text'
          ? <TextSheet lift={lift} open={sheet} wide={!duo} inset={bleed} theme={near} night={dusky && !theme.dark && !facing} dark={theme.dark} size={size} onSize={setSize} onDark={setPicked} />
          : <QuietSheet lift={lift} open={sheet} wide={!duo} inset={bleed} theme={near} night={dusky && !theme.dark && !facing} still={still} music={music} minutes={staying === 'no' ? minutes : null} onMinutes={setMinutes} veil={veil ? (f.kind === 'closed' ? f.strip : 0) : undefined} />}
        <Page lift={lift} H={f.H} open={sheet} theme={near} inset={bleed} over={facing ? <Clip x={0} w={W + bleed} h={f.H}><View style={{ marginLeft: -f.page.x }}><Sky sky={sky} width={f.W} height={f.H} band={melt} leaf={leaf} dawn={dawn} /></View></Clip> : undefined}>
        <Animated.ScrollView ref={scroller} onScroll={onScroll} onContentSizeChange={remark} scrollEventThrottle={1} snapToOffsets={top ? [0, top - band] : undefined} snapToEnd={false} showsVerticalScrollIndicator={false} scrollEnabled={!sheet} keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentInsetAdjustmentBehavior="never">
          <View style={[styles.hero, off, flush, { height: f.H, paddingTop: (duo ? 0 : f.top) + room.hero.top, paddingBottom: room.hero.bottom }]}>
            <Leaves y={y} by={LEAVE.weekday}><Animated.Text onLongPress={toFirst} suppressHighlighting maxFontSizeMultiplier={1.4} style={[{ ...face('title', SIZE.title.small), color: dim && !still ? night.ink : theme.ink }, weekday]}>{hour.greeting}</Animated.Text></Leaves>
            <Pressable accessible={false} onLayout={(e) => { const { y: under, height } = e.nativeEvent.layout; setHero({ top: under + height, under }); }} style={styles.meter} delayLongPress={LONG} onLongPress={() => setMeter((m) => !m)} />
            {facing ? <Leaves y={y} by={LEAVE.title}><Animated.Text maxFontSizeMultiplier={1.4} style={[styles.series, { color: theme.ink }, weekday]}>{DAY.book}</Animated.Text></Leaves> : null}
            <Leaves y={y} by={LEAVE.title}><Words ref={title} key={ahead ? 'after' : 'before'} text={DAY.title} size={SIZE.title[ahead ? 'finished' : 'hero'][facing ? 'open' : shape]} color={theme.ink} heading align={align} {...share} /></Leaves>
            <Leaves y={y} by={LEAVE.passage}><Words ref={passage} key={ahead ? 'after' : 'before'} text={ahead ? DAY.tomorrow : DAY.passage} size={ahead ? SIZE.title.small : SIZE.read.from} role={ahead ? 'title' : 'read'} color={ahead ? theme.ink : theme.accent} leading={LEADING.passage} style={{ marginTop: SPACE[ahead ? 4 : 3], marginBottom: SPACE[7] }} align={align} {...share} /></Leaves>
            <Leaves y={y} by={LEAVE.button}><Animated.View style={[styles.begin, facing && styles.start, beginS]}><Button gold={!finished} pill={finished} label={finished ? DAY.again : DAY.begin} onPress={begin} onHold={gather} still={still} theme={theme} sky={sky} mid={mid} style={finished ? { minHeight: TOUCH.button, justifyContent: 'center' } : undefined} /></Animated.View></Leaves>
          </View>

          <View nativeID="mark-psalm" onLayout={(e) => { mark('psalm', e.nativeEvent.layout.y); setTop(Math.round(e.nativeEvent.layout.y)); }}>
            {facing ? <View style={{ height: room.psalm }} /> : <LinearGradient colors={paper} style={{ height: room.psalm }} />}
            <View style={[pad, sheetPad, { paddingTop: SPACE[2], backgroundColor: facing ? undefined : theme.paper }]}>
              <View style={[styles.ref, f.kind === 'open' ? styles.past : null]}>
                {f.kind === 'open' ? <View accessible accessibilityRole="header" accessibilityLabel={DAY.passage} style={[styles.unseen, styles.meter]} /> : <Text accessibilityRole="header" maxFontSizeMultiplier={1.4} style={{ ...face('title', SIZE.title.heading), color: theme.ink }}>{DAY.passage}</Text>}
                <Button label={DAY.skip} name="Skip to the reading" onPress={skip} theme={theme} style={{ marginRight: -SPACE[4] }} />
              </View>
              {PSALM.map((t, i) => (
                <View key={i} nativeID={`verse-${i}`} onLayout={(e) => { const top = e.nativeEvent.layout.y; spots.modify((s) => { 'worklet'; s[i] = top + room.psalm; return s; }); }}>
                  <Verse n={i + 1} text={t} here={i === verse} size={size} theme={theme} still={still} onKeep={onKeep} onFly={onFly} />
                </View>
              ))}
            </View>
            <Animated.View style={tailS}>{facing ? <View style={{ height: TAIL }} /> : <LinearGradient colors={[theme.paper, theme.paper0]} style={{ height: TAIL }} />}</Animated.View>
          </View>

          <View nativeID="mark-gap" onLayout={(e) => { mark('gap', e.nativeEvent.layout.y); mark('gapH', e.nativeEvent.layout.height); }} style={[styles.gap, off, { minHeight: f.H * PAGE.nightFor[f.kind], paddingTop: room.night }]}>
            {/* Open, it is drawn on the other page, and still read out here, between the psalm and the reading. */}
            {f.kind === 'open' ? <View accessible accessibilityRole="text" accessibilityLabel={DAY.line} style={styles.unseen} /> : <Animated.View style={lineS}><Words ref={line} shown={seen.current.has('line')} text={DAY.line} size={SIZE.title.line[shape]} color={night.ink} within={W - 48} {...share} /></Animated.View>}
          </View>

          <Animated.View nativeID="mark-body" style={bodyS} onLayout={(e) => mark('body', e.nativeEvent.layout.y)}>
            <Fade {...turn} bare={facing} style={{ height: BODY_TOP }} />
            <Paper {...turn} top={paperTop} rows={rows} fade={fades} past={TAIL} bare={facing} head={facing ? 0 : lid.solid + SPACE[2]} sun={climbs} style={{ paddingLeft: room.read.paddingLeft, paddingRight: room.read.paddingRight + bleed, paddingTop: SPACE[2] }} words={reading} />
            <Animated.View style={endS}><Fade {...turn} plain bare={facing} up style={{ height: TAIL }} /></Animated.View>
          </Animated.View>

          <View nativeID="mark-ask" onLayout={(e) => { mark('ask', e.nativeEvent.layout.y); mark('askH', e.nativeEvent.layout.height); }} style={[styles.gap, off, flush, { minHeight: f.H * 0.94, paddingTop: room.ask }]}>
            <Words ref={question} text={DAY.question} size={askSize} color={theme.ink} heading within={across} align={align} {...share} />
            <Animated.View style={[styles.answer, askS]}><Field value={answer} onChange={setAnswer} label={DAY.question} placeholder={DAY.placeholder} theme={theme} still={still} flush={facing} /></Animated.View>
            <Animated.View style={askS} onLayout={(e) => setUnder(Math.ceil(e.nativeEvent.layout.y + e.nativeEvent.layout.height))}><Button gold={!!own} pill={!own} label={own ? DAY.pray : DAY.on} onPress={pray} onHold={own ? gather : undefined} still={still} theme={theme} sky={sky} mid={mid} style={styles.on} /></Animated.View>
          </View>

          <View nativeID="mark-prayer" onLayout={(e) => { mark('prayer', e.nativeEvent.layout.y); mark('end', e.nativeEvent.layout.y + e.nativeEvent.layout.height); }} style={[styles.gap, off, flush, { minHeight: f.H, justifyContent: 'flex-end', paddingBottom: room.prayer }]}>
            {own ? <Animated.View style={[styles.own, ownS]}><Text numberOfLines={OWN.lines} style={{ ...face('read', SIZE.read.passage, LEADING.passage), color: theme.ink, textAlign: align }}>{own}</Text></Animated.View> : null}
            <Animated.View style={clearS}><Words ref={prayer} text={DAY.prayer} size={askSize} color={theme.ink} within={across} align={align} style={{ marginBottom: room.prayerGap }} {...share} /></Animated.View>
            <View style={[styles.stay, facing && styles.start, duo ? null : { marginBottom: SPACE[8] }]}>
              <Animated.View style={stayS} pointerEvents={staying === 'no' ? 'auto' : 'none'} accessibilityElementsHidden={staying !== 'no'} importantForAccessibility={staying === 'no' ? 'auto' : 'no-hide-descendants'}><Button pill label={QUIET_WORDS.stay(minutes)} onPress={stayNow} theme={theme} still={still} /></Animated.View>
              {/* How long is left sits up by the prayer, out of the sun's way. */}
              {staying === 'on' && !bare && !sheet ? <Animated.Text entering={still ? undefined : FadeIn.duration(QUIET.show)} exiting={still ? undefined : FadeOut.duration(QUIET.show)} maxFontSizeMultiplier={1.5} style={[styles.left, { color: theme.ink, textAlign: align, top: duo ? SPACE[2] : -TOUCH.tool }]}>{QUIET_WORDS.left(left)}</Animated.Text> : null}
            </View>
            <Animated.View ref={button} collapsable={false} pointerEvents={bare ? 'none' : 'auto'} style={amenS}><Button gold narrow={f.kind === 'phone' && f.W < 390} label={DAY.amen} name="Amen. Finishes Day 3" onPress={sayAmen} here={praying} onHold={(down) => gather(down, true)} still={still} theme={theme} sky={sky} mid={mid} /></Animated.View>
          </View>
        </Animated.ScrollView>
        {facing ? null : <>
        <Animated.View pointerEvents="none" style={[styles.foot, { height: fade.height }, foot]}><Fade {...thins} locations={[0, 1 - fade.solid / fade.height]} style={styles.fill} /></Animated.View>
        <Animated.View pointerEvents="none" style={[styles.head, { height: lid.height }, head]}><Fade {...thins} up locations={[lid.solid / lid.height, 1]} style={styles.fill} /></Animated.View>
        <View pointerEvents="none" style={{ position: 'absolute', left: -f.page.x, top: 0 }}>
          <Clip x={f.page.x} w={W + bleed} h={topBand.to - 2}><Sky sky={sky} width={f.W} height={f.H} band={topBand} dawn={dawn} /></Clip>
        </View>
        </>}
        </Page>
      </Animated.View>

      {theme.dark ? <Animated.View pointerEvents="none" style={[styles.warm, warmS]}><LinearGradient colors={WARMTH} style={styles.fill} /></Animated.View> : null}
      {climbs ? <Sun edge={edgeOf} morning={morning} sun={climbs} on={climbing} /> : null}
      {waking ? <Morning f={f} sky={sky} night={night} still={still} on={place === 'first'} onRise={wake} /> : null}
      {meter ? <Meter color={theme.ink} top={f.top + 4} onStudio={place === 'day' && staying === 'no' ? () => { setMeter(false); seen.current.clear(); setStudio(true); } : undefined} theme={theme} /> : null}
      <Animated.View style={[styles.tool, duo ? { right: beside(f), bottom: PAGE.tools.foot + PAGE.tools.apart } : { right: SPACE[6] + PAGE.tools.apart, bottom: PAGE.tools.foot }, toolS]}><Glass label="Text" onPress={() => openSheet('text')} theme={near}><Text style={{ ...face('read', SIZE.read.tool), color: near.ink }}>Aa</Text></Glass></Animated.View>
      <Animated.View style={[styles.tool, { right: duo ? beside(f) : SPACE[6], bottom: PAGE.tools.foot }, musicS]}><Glass label={DAY.music} onPress={() => openSheet('quiet')} theme={near}><Bars on={music.on} still={still} color={near.ink} /></Glass></Animated.View>
      <Spark ref={spark} sky={sky} />
      {/* While the reader is quiet, a touch anywhere brings back the time and Amen. */}
      {bare ? <Pressable accessibilityRole="button" accessibilityLabel={QUIET_WORDS.left(left)} accessibilityHint="Shows Amen" onPressIn={() => setShown(true)} onPress={() => setShown(true)} style={StyleSheet.absoluteFill} /> : null}

      <Animated.View style={[styles.page, { left: f.page.x, width: W }, finS]} pointerEvents={place === 'fin' ? 'auto' : 'none'} accessibilityElementsHidden={place !== 'fin'} importantForAccessibility={place === 'fin' ? 'auto' : 'no-hide-descendants'}>
        <Pressable accessible={false} style={[styles.fin, flush, { paddingTop: f.top + SPACE[3], paddingBottom: PAGE.finish[f.kind] }]} onPress={finishNow}>
          {/* The space above gives way first, so a long verse or larger text never meets the way back. */}
          <View onLayout={(e) => setVerseTop(f.kind === 'open' ? 0 : Math.round(e.nativeEvent.layout.y + e.nativeEvent.layout.height))} style={f.kind === 'open' ? { flexGrow: 1 } : { flexShrink: 1, flexBasis: f.H * (f.kind === 'phone' ? 466 / 852 : 0.47) - f.top - 12 }} />
          {/* Open, the verse is already large on the page of sky. */}
          {f.kind === 'open' ? null : <>
          <Words ref={carry} key={carried} shown={place === 'fin'} text={held.text} size={Math.round(heroSize(held.text) * (f.kind === 'phone' ? Math.min(1, f.H / 780) : 1))} leading={LEADING.verse} color={theme.ink} heading within={W - 48} {...share} />
          <Animated.Text style={[styles.carried, { color: theme.accent }, fromS]}>{held.from}</Animated.Text>
          </>}
          <Words ref={done} text={DAY.done} role={facing ? 'title' : 'read'} size={facing ? SIZE.title.heading : SIZE.read.passage} shown={place === 'fin'} color={theme.ink} align={align} {...share} />
          <View style={f.kind === 'open' ? { height: 40 } : { flexGrow: 1, minHeight: 16 }} />
          <Animated.View style={backS}><Button pill label={DAY.back} onPress={home} theme={theme} /></Animated.View>
        </Pressable>
      </Animated.View>
    </View>
  );
}

/** Today's lines step aside at their own pace as the page comes up. */
function Leaves({ y, by, children }: { y: SharedValue<number>; by: readonly [number, number]; children: React.ReactNode }) {
  const p = useDerivedValue(() => (y.value < 2 ? 0 : Math.min(y.value, by[0])));
  const s = useAnimatedStyle(() => ({ opacity: 1 - p.value / by[0], transform: [{ translateY: -p.value * by[1] }] }));
  return <Animated.View style={s}>{children}</Animated.View>;
}

/** Shows a slice of a full-width layer. */
function Clip({ x, w, h, children }: { x: number; w: number; h: number; children: React.ReactNode }) {
  return <View style={{ position: 'absolute', left: x, top: 0, width: w, height: h, overflow: 'hidden' }}><View style={{ position: 'absolute', left: -x, top: 0 }}>{children}</View></View>;
}

/** Before that it is the title page of the spread. */
const TITLE = { at: -5, text: DAY.passage, from: DAY.title };
/** Open Duo: the page of sky beside the words. It holds the verse you kept, and until you keep one, a line you have already read. */
function Beside({ told, f, on, y, marks, verse, place, kept, carried, stay, away, theme, sky, still }: { /** Whether the promise on the page has been told, from 0 to 1. */ told: SharedValue<number>; away: SharedValue<number>; sky: SkyHandle; f: Frame; on: SharedValue<number>; y: SharedValue<number>; marks: SharedValue<Marks>; verse: number; place: Place; /** The verse they kept last, if they have. */ kept: number | null; carried: number; stay: SharedValue<number>; theme: Theme; still: boolean }) {
  // The dawn has this side to itself. Then the promise stands beside the question and the prayer, and after Amen the verse they kept.
  const [late, setLate] = useState(false);
  useAnimatedReaction(() => y.value > marks.value.body, (v, was) => { if (v !== was) scheduleOnRN(setLate, v); });
  const now = useMemo(() => (place === 'fin' ? { at: -1, ...verseOf(carried) } : late ? { at: -3, ...PROMISE } : kept ? { at: -4, ...verseOf(kept) } : [...BESIDE].reverse().find((b) => verse >= b.at) ?? TITLE), [carried, kept, late, place, verse]);
  const [held, setHeld] = useState(now);
  const turn = useSharedValue(1);
  useEffect(() => {
    if (held === now) return;
    turn.value = withTiming(0, { duration: still ? REDUCED : FADE.short });
    const t = setTimeout(() => { setHeld(now); turn.value = withTiming(1, { duration: still ? REDUCED : FADE.short }); }, still ? REDUCED : FADE.short);
    return () => clearTimeout(t);
  }, [now]); // eslint-disable-line
  const text = useAnimatedStyle(() => ({ opacity: on.value * stay.value * (1 - away.value) * turn.value * ramp(0.6, 1, y.value / Math.max(1, marks.value.psalm)) * (1 - ramp(marks.value.gap - f.H * 0.66, marks.value.gap - f.H * 0.46, y.value) + told.value * ramp(marks.value.ask - f.H * 0.95, marks.value.ask - f.H * 0.7, y.value)) }));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: f.W / 2 }}>
      <Animated.View style={[styles.low, { bottom: SPACE[12] }, text]} accessibilityElementsHidden={held.at !== -1} importantForAccessibility={held.at === -1 ? 'auto' : 'no-hide-descendants'}>
        <Words key={held.text + held.at} shown text={held.text} size={held.at === TITLE.at ? SIZE.title.hero.duo : held.at === -1 && held.text.length < BRIEF ? SIZE.title.beside.short : SIZE.title.beside.line} cap={held.at === -1 ? 1 : 1.1} leading={LEADING.verse} align="left" within={f.W / 2 - 96} color={theme.ink} theme={theme} sky={sky} still={still} />
        {/* In the dark the horizon glows behind it, where gold is too faint for words this small. */}
        <Text maxFontSizeMultiplier={1.4} style={[styles.from, { color: theme.dark ? theme.ink : theme.accent }]}>{held.from}</Text>
      </Animated.View>
    </View>
  );
}

/** A verse with fewer letters than this is a short one. */
const BRIEF = 45;
/** A kept verse is the largest thing on the finish, and steps down so a long one still sits in four lines. */
const heroSize = (t: string) => (t.length < BRIEF ? SIZE.title.verse : t.length < 66 ? SIZE.title.verseMid : SIZE.title.verseLong);
/** The round tools stand in the middle of the Duo's strip. */
const beside = (f: Frame) => (f.strip - TOUCH.tool) / 2;
/** The reading, and the verses set apart in it, against the reader's own text size. */
const STEP = { below: 2, above: 3 };
/** The promise in the reading, and when its place in the book and the words after it come. */
const DAWN = BODY.findIndex((b) => 'dawn' in b && b.dawn);
const TOLD = { from: [0, 0.5], after: [0.4, 1] } as const;
/** The paper at the page's top, and how much of it is solid before it thins. */
const LID = { duo: { height: 62, solid: 34 }, phone: { height: 180, solid: 130 } };
/** The fade at the foot of the page: its height, and how much of that is plain paper. */
const FOOT = { duo: { height: 74, solid: 30 }, phone: { height: 110 + TOOLS.room, solid: 92 } };
/** How long a page takes to thin into the sky at its end. */
const TAIL = 190;
/** How much of the tail is left as the part after it, which starts at `next`, comes up the screen. It goes once its own top is out of sight, under the `roof`, the page's soft edge. */
const tailOf = (next: number, y: number, roof: number) => { 'worklet'; return 1 - ramp(next - TAIL - roof, next - TAIL, y); };
/** A verse as it is carried out of the reading: its short form, and where it is from. */
const verseOf = (n: number) => ({ text: SHORT[n - 1]!, from: `${DAY.passage}:${n}` });
/** The page thins at the top this far down the screen, and has gone this long before the page's own end. */
const HEAD = { duo: 34, phone: 106, over: 114 };
/** On the Duo, where the sky above a page has all gone into it. */
const MELT = 44;
/** The paper coming in above the reading. */
const BODY_TOP = 96;

const styles = StyleSheet.create({
  answer: { alignSelf: 'stretch', marginTop: SPACE[6] },
  unseen: { height: TOUCH.least, alignSelf: 'stretch' },
  on: { marginTop: SPACE[5], minHeight: TOUCH.button, justifyContent: 'center' },
  stay: { minHeight: TOUCH.least, marginBottom: SPACE[5], alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  left: { ...face('uiMedium', SIZE.ui.button), position: 'absolute', left: 0, right: 0, textAlign: 'center' },
  own: { alignSelf: 'stretch', marginBottom: SPACE[6] },
  carried: { ...face('read', SIZE.read.from), marginTop: SPACE[3], marginBottom: SPACE[10] },
  begin: { alignItems: 'center' },
  start: { alignItems: 'flex-start' },
  series: { ...face('title', SIZE.title.small), marginBottom: SPACE[2] },
  meter: { flex: 1, alignSelf: 'stretch' },
  fill: { flex: 1 },
  page: { position: 'absolute', top: 0, bottom: 0 },
  hero: { alignItems: 'center', paddingHorizontal: SPACE[6] },
  ref: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: TOUCH.least, marginBottom: SPACE[5] },
  /** Open, the title is on the other page, so only the way past is left here. */
  past: { marginBottom: SPACE[1] },
  gap: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: SPACE[6], ...PAGE.gap },
  read: { marginBottom: SPACE[5] },
  inside: { marginVertical: SPACE[10] },
  from: { ...face('read', SIZE.read.from), marginTop: SPACE[3] },
  tool: { position: 'absolute' },
  head: { position: 'absolute', left: 0, right: 0, top: 0 },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  fin: { flex: 1, alignItems: 'center', paddingHorizontal: SPACE[6] },
  warm: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '48%' },
  low: { position: 'absolute', left: SPACE[12], right: SPACE[12] },
});
