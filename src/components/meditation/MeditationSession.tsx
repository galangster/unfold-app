import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { PauseIcon, PlayIcon, SkipBackIcon, SkipForwardIcon, WavesIcon } from '@/components/icons';
import { alpha } from '@/components/ui/utils/alpha';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { CloseButton } from '@/components/ui/CloseButton';
import { PressFade } from '@/components/ui/PressFade';
import { PressScale } from '@/components/ui/PressScale';
import { Sheet } from '@/components/ui/Sheet';
import { Toggle } from '@/components/ui/Toggle';
import { Hold, Passage } from '@/constants/animations';
import { LightMove, SceneMove, SECOND } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { IconSize, IconWeight, Measure, PressOpacity, Size, Spacing } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { TextCap, Type, Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useAppForegrounded } from '@/hooks/useAppForegrounded';
import { useIdleKeepAwake } from '@/hooks/useIdleKeepAwake';
import { useScreenReaderEnabled } from '@/hooks/useScreenReaderEnabled';
import { Arrive, Leave } from '@/lib/arrive';
import { Touch } from '@/lib/haptics';
import { breathesWith, breathingAt, breathTurnAt, cueAt, partAt, type Session } from '@/lib/meditation/assemble';
import { leaveMeditation, mixMeditation, placeIn, SKIP_SECONDS, skipMeditation, toggleMeditation, useMeditationPlayer } from '@/lib/meditation/player';
import { useMeditationChoices } from '@/lib/meditation/state';
import { useTheme } from '@/lib/theme';
import { SoundMixer } from './SoundMixer';

/** How often it looks where it is (ms). */
const LOOK_MS = 250;
/** Words stay this long after they are said (seconds). */
const LINGER = 2.2;
/** On a page shorter than this, the largest type leaves no room for a whole line of a passage. */
const SHORT_PAGE = 700;
/** The controls go out this long after the last touch. */
const REST_AFTER = Hold.undo;
/** The sky has cleared once this share of the session is over. */
const CLEAR = { from: 0.06, pace: 1.5, steps: 60 } as const;
/** The room the controls take until they have been measured. */
const FOOT_ROOM = 190;
/** Where the words begin while they fit above the controls (share of the height). */
const WORDS_AT = 0.58;

const clock = (seconds: number): string => {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};
const spoken = (seconds: number): string => {
  const minutes = Math.round(seconds / 60);
  return minutes < 1 ? 'less than a minute' : `${minutes} minute${minutes === 1 ? '' : 's'}`;
};

/** Something about where the session is, looked up a few times a second. It draws again only when the answer changes. */
function useAt<T extends string | number>(ask: (session: Session, now: number) => T, none: T): T {
  const read = useCallback(() => {
    const state = useMeditationPlayer.getState();
    return state.session ? ask(state.session, placeIn(state)) : none;
  }, [ask, none]);
  const [answer, setAnswer] = useState(read);
  const status = useMeditationPlayer((state) => state.status);
  const from = useMeditationPlayer((state) => state.from);
  useEffect(() => {
    const look = () => setAnswer(read());
    look();
    if (status !== 'playing') return;
    const timer = setInterval(look, LOOK_MS);
    return () => clearInterval(timer);
  }, [from, read, status]);
  return answer;
}
/** The line being said, or -1 in the quiet between two. */
const sayingAt = (session: Session, now: number): number => {
  const index = cueAt(session, now);
  const cue = session.cues[index];
  return cue && now < cue.until + LINGER ? index : -1;
};
const secondAt = (_: Session, now: number): number => Math.floor(now);
/** How far the sky has cleared, in steps too small to see. */
const clearedAt = ({ seconds }: Session, now: number): number => {
  const share = Math.min(1, Math.max(0, (now / seconds) * CLEAR.pace - CLEAR.from));
  return Math.round(share * share * (3 - 2 * share) * CLEAR.steps) / CLEAR.steps;
};

/** A line for each part, filled as far as it has been heard. */
function PartsLine({ session, now }: { session: Session; now: number }) {
  const { colors } = useTheme();
  return (
    <View style={styles.parts}>
      {session.parts.map(({ from, to }, i) => {
        const heard = Math.min(1, Math.max(0, (now - from) / Math.max(1, to - from)));
        return (
          <View key={`${from}-${i}`} style={[styles.part, { flex: to - from, backgroundColor: alpha(colors.text, Tint.line) }]}>
            <View style={[styles.heard, { width: `${heard * 100}%`, backgroundColor: colors.accent }]} />
          </View>
        );
      })}
    </View>
  );
}

/** The parts and the time, the only things here that change every second. */
function Progress({ session }: { session: Session }) {
  const { colors } = useTheme();
  const now = useAt(secondAt, 0);
  const time = [styles.time, { color: colors.textMuted }];
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={`${spoken(session.seconds - now)} left`}>
      <PartsLine session={session} now={now} />
      <View style={styles.times}>
        <Text maxFontSizeMultiplier={TextCap.control} style={time}>{clock(now)}</Text>
        <Text maxFontSizeMultiplier={TextCap.control} style={time}>{clock(session.seconds - now)}</Text>
      </View>
    </View>
  );
}

/** The meditation itself: a line at a time over the sky, and controls that go out when they aren't needed. */
export function MeditationSession({ calm, seconds, breath, lane, insetTop, insetBottom, onLeave, onWrite }: {
  /** It began at a reading, so what came up can be written on that day's page. */
  onWrite?: () => void;
  /** How far the sky has cleared. The session clears it as it goes. */
  calm: SharedValue<number>;
  /** The clock of the sky, and how far its breath is moved to breathe with the words. */
  seconds: SharedValue<number>;
  breath: SharedValue<number>;
  /** The lane the words and the controls stand in. */
  lane: { left: number; width: number };
  insetTop: number;
  insetBottom: number;
  /** After the end it is told that the meditation was heard. */
  onLeave: (heard: boolean) => void;
}) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const listens = useScreenReaderEnabled();
  const foregrounded = useAppForegrounded();
  const { status, session, meditation, mix } = useMeditationPlayer();
  const { words, set } = useMeditationChoices();
  const saying = useAt(sayingAt, -1);
  const partIndex = useAt(partAt, 0);
  const cleared = useAt(clearedAt, 0);
  const turn = useAt(breathTurnAt, -1);
  const breathing = turn >= 0;
  const from = useMeditationPlayer((state) => state.from);
  const { height } = useWindowDimensions();
  const [footTall, setFootTall] = useState(FOOT_ROOM);
  const [sound, setSound] = useState(false);
  const awake = useIdleKeepAwake({ tag: 'meditation', forMs: 60 * 60 * SECOND, active: status === 'playing' });

  const [shown, setShown] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stays = listens || status !== 'playing' || sound;
  const wake = useCallback(() => {
    awake();
    setShown(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setShown(false), REST_AFTER);
  }, [awake]);
  useEffect(() => {
    wake();
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [wake]);
  const visible = shown || stays;
  const light = useSharedValue(1);
  useEffect(() => { light.value = withTiming(visible ? 1 : 0, visible ? Passage.arrive : LightMove.pass); }, [light, visible]);
  const controls = useAnimatedStyle(() => ({ opacity: light.value }));

  useEffect(() => {
    calm.value = reducedMotion ? cleared : withTiming(cleared, SceneMove.clears);
  }, [calm, cleared, reducedMotion]);

  // While the words lead a breath, the light breathes in when they do.
  useEffect(() => {
    if (!session || !breathing || status !== 'playing' || reducedMotion || !foregrounded) return;
    const into = breathingAt(session, placeIn(useMeditationPlayer.getState()));
    breath.value = withTiming(breathesWith(seconds.value, into, breath.value), SceneMove.clears);
  }, [breath, breathing, foregrounded, from, reducedMotion, seconds, session, status]);
  // Eyes are shut by now, so each turn of the breath and the end can be felt. Taken up again in the middle of one, it waits for the next.
  const felt = useRef(-1);
  useEffect(() => {
    if (turn < 0) felt.current = -1;
    if (turn < 0 || status !== 'playing' || felt.current === turn) return;
    felt.current = turn;
    if (turn % 2 === 0) Touch.breathIn();
    else Touch.breathOut();
    return Touch.still;
  }, [status, turn]);
  useEffect(() => { if (status === 'ended') Touch.blooms(); }, [status]);

  const cue = session?.cues[saying];
  // Only a recording speaks for itself. Android reads the live region below, while the words are shown.
  const aloud = cue && !cue.clip && listens && (Platform.OS === 'ios' || !words) ? cue.text : null;
  useEffect(() => { if (aloud) AccessibilityInfo.announceForAccessibility(aloud); }, [aloud]);

  if (!session || !meditation) return null;

  if (status === 'ended') {
    return (
      <Animated.View entering={reducedMotion ? undefined : Arrive.linger()} style={[styles.end, lane, { paddingBottom: insetBottom + Spacing['8'] }]} testID="meditation-end">
        <Text accessibilityRole="header" style={[styles.endTitle, { color: colors.text }]}>{meditation.title}</Text>
        <Text style={[styles.endLine, { color: colors.textMuted }]}>{`${spoken(session.seconds)} with ${meditation.reference}`}</Text>
        <Button size="hero" fullWidth lit label="Amen" onPress={() => { leaveMeditation(); onLeave(true); }} style={styles.amen} testID="meditation-amen" />
        {onWrite ? <Button variant="ghost" label="Write a line" onPress={() => { leaveMeditation(); onWrite(); }} style={styles.write} /> : null}
      </Animated.View>
    );
  }

  const part = session.parts[partIndex];
  const playing = status === 'playing';
  const largest = height < SHORT_PAGE ? TextCap.control : undefined;

  return (
    <View style={StyleSheet.absoluteFill} testID="meditation-session">
      <PressFade
        surface
        activeOpacity={PressOpacity.none}
        // Switch Control and Voice Control need a way to bring the controls back.
        accessible={!visible}
        importantForAccessibility={visible ? 'no' : 'yes'}
        accessibilityRole="button"
        accessibilityLabel="Show the controls"
        style={StyleSheet.absoluteFill}
        onPress={() => (shown ? setShown(false) : wake())}
        testID="meditation-touch"
      />
      <View pointerEvents="none" style={[styles.words, lane, { top: insetTop + Size.action, bottom: footTall }]}>
        {/* Long words in large type rise into this, so they never reach the controls. */}
        <View style={[styles.above, { height: height * WORDS_AT - insetTop - Size.action }]} />
        {words && cue ? (
          <Animated.View
            key={`${saying}-${cue.id}`}
            entering={reducedMotion ? undefined : Arrive.linger()}
            exiting={reducedMotion ? undefined : Leave.quick()}
          >
            <Text maxFontSizeMultiplier={largest} accessibilityLiveRegion="polite" style={[styles.said, { color: colors.text }]}>{cue.text}</Text>
            {cue.passage && cue.text !== meditation.reference ? <Text style={[styles.from, { color: colors.accent }]}>{meditation.reference}</Text> : null}
          </Animated.View>
        ) : null}
      </View>

      <Animated.View pointerEvents={visible ? 'box-none' : 'none'} style={[StyleSheet.absoluteFill, controls]}>
        <View style={[styles.top, lane, { top: insetTop + Spacing['2'] }]}>
          <CloseButton on="page" accessibilityLabel="Leave this meditation" onPress={() => { leaveMeditation(); onLeave(false); }} testID="meditation-leave" />
          <Text maxFontSizeMultiplier={TextCap.control} style={[styles.partName, { color: colors.textMuted }]}>{part?.name ?? ''}</Text>
          <PressScale accessibilityRole="button" accessibilityLabel="Sound" onPress={() => { wake(); setSound(true); }} style={styles.icon} testID="meditation-mix">
            <WavesIcon size={IconSize['2xl']} color={colors.textMuted} weight={IconWeight.base} />
          </PressScale>
        </View>

        <View onLayout={({ nativeEvent }) => setFootTall(nativeEvent.layout.height)} style={[styles.foot, lane, { paddingBottom: insetBottom + Spacing['6'] }]}>
          <Progress session={session} />
          <View style={styles.buttons}>
            <PressScale accessibilityRole="button" accessibilityLabel={`Back ${SKIP_SECONDS} seconds`} onPress={() => { wake(); skipMeditation(-SKIP_SECONDS); }} style={styles.icon}>
              <SkipBackIcon size={IconSize['2xl']} color={colors.text} weight={IconWeight.base} />
            </PressScale>
            <PressScale accessibilityRole="button" accessibilityLabel={playing ? 'Pause' : 'Play'} onPress={() => { void Touch.tap(); wake(); toggleMeditation(); }} style={styles.main} testID="meditation-toggle">
              {playing
                ? <PauseIcon size={IconSize['3xl']} color={colors.text} weight={IconWeight.on} />
                : <PlayIcon size={IconSize['3xl']} color={colors.text} weight={IconWeight.on} />}
            </PressScale>
            <PressScale accessibilityRole="button" accessibilityLabel={`Forward ${SKIP_SECONDS} seconds`} onPress={() => { wake(); skipMeditation(SKIP_SECONDS); }} style={styles.icon}>
              <SkipForwardIcon size={IconSize['2xl']} color={colors.text} weight={IconWeight.base} />
            </PressScale>
          </View>
        </View>
      </Animated.View>

      <Sheet visible={sound} onClose={() => { setSound(false); wake(); }} bottomPadding={Spacing['6']}>
        <Text accessibilityRole="header" style={[styles.sheetTitle, { color: colors.text }]}>Sound</Text>
        <SoundMixer mix={mix} onChange={mixMeditation} />
        <View style={styles.wordsRow}>
          <Text style={[styles.wordsLabel, { color: colors.text }]}>Show the words</Text>
          <Toggle value={words} onValueChange={(next: boolean) => set({ words: next })} accessibilityLabel="Show the words" />
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  above: { flexShrink: 1 },
  words: { position: 'absolute', paddingHorizontal: Spacing['6'], alignItems: 'center' },
  said: { ...Type.block.title['2xl'], textAlign: 'center', maxWidth: Measure.panel },
  from: { ...Type.line.text.sm, textAlign: 'center', marginTop: Spacing['3'] },
  top: { position: 'absolute', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing['3'] },
  partName: { ...Type.line.text.sm },
  icon: { width: Size.touch, height: Size.touch, alignItems: 'center', justifyContent: 'center' },
  main: { width: Size.rowLarge, height: Size.rowLarge, alignItems: 'center', justifyContent: 'center' },
  foot: { position: 'absolute', bottom: 0, paddingHorizontal: Spacing['6'] },
  parts: { flexDirection: 'row', gap: Spacing['1'] },
  part: { height: Spacing['0.5'], borderRadius: Radius.full, overflow: 'hidden' },
  heard: { height: '100%' },
  times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: Spacing['2'] },
  time: { ...Type.line.text.xs, fontVariant: ['tabular-nums'] },
  buttons: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing['8'], marginTop: Spacing['4'] },
  sheetTitle: { ...Typography.sheetTitle, marginBottom: Spacing['3'] },
  wordsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: Size.row },
  wordsLabel: { ...Type.line.medium.base },
  end: { position: 'absolute', bottom: 0, paddingHorizontal: Spacing['6'], alignItems: 'center' },
  endTitle: { ...Typography.displayLg, textAlign: 'center' },
  endLine: { ...Type.block.text.base, textAlign: 'center', marginTop: Spacing['2'] },
  write: { marginTop: Spacing['2'] },
  amen: { marginTop: Spacing['8'], maxWidth: Measure.action },
});
