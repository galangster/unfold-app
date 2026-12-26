import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, State } from 'react-native-gesture-handler';
import Animated, {
  interpolateColor,
  runOnJS,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LightField } from '@/components/light/LightField';
import { lampEffect } from '@/components/light/lamp-shader';
import { inSteps } from '@/components/light/useFlow';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { TapAway } from '@/components/ui/TapAway';
import { Hold, Move } from '@/constants/animations';
import { Flow, LampMove, LightMove } from '@/constants/light';
import { Tracking } from '@/constants/fonts';
import { Veil } from '@/constants/tint';
import { PressOpacity, Size, Spacing } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Touch } from '@/lib/haptics';
import { FACE, fingerFrom, LAMP_REACH, LAMP_RISE, LAMP_SIGN, LAMP_SINK, LAMP_SLIDE, LAMP_WARM, LAMP_WIDTH, lampPlaces, lightOn, PLACE_FOOT, placeOver, placeRoom, placeUnder, SIGN_DROP } from '@/lib/lamp';
import { lampHeard, lampRead } from '@/lib/lamp-read';
import { LampSound, loadLampSounds } from '@/lib/lamp-sounds';
import { useTheme } from '@/lib/theme';
import { useTodayTour } from '@/lib/today-tour';
import { VISIBLE_TAB_GROUPS } from '@/lib/visible-tabs';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { PartBesideLamp } from './BesideLamp';
import { useLampClock } from './useLampClock';

export type LampItem = {
  key: string;
  label: string;
  /** Where it leads from the words on the page now, when it doesn't lead where it always does. */
  line?: string;
  accessibilityLabel: string;
  testID: string;
  /** The place the reader is in. */
  lit: boolean;
  /** The reader's own picture stands in its sign. */
  face?: boolean;
  onPress: () => void;
};

const SIGN_HEIGHT = Spacing['10'];
const FACE_SIZE = Math.round(FACE * LAMP_SIGN);
/** What a move of the lamp is, to the hand, to the ear and to the tour of Today, which teaches it. */
const felt = {
  open: () => { Touch.opens(); LampSound.open(); useTodayTour.getState().lampDid('open'); },
  close: () => { LampSound.close(); useTodayTour.getState().lampDid('close'); },
  /** The light is by no place any more. */
  apart: () => useTodayTour.getState().lampDid({ near: -1 }),
  near: (index: number) => { Touch.notch(index / (PLACES.length - 1)); LampSound.near(index); useTodayTour.getState().lampDid({ near: index }); },
  choose: (index: number) => { Touch.arrives(); LampSound.arrive(index); useTodayTour.getState().lampDid('choose'); },
};
const AnimatedText = Animated.createAnimatedComponent(Text);
const PLACES = VISIBLE_TAB_GROUPS.map((_, index) => index);
const MIDDLE = (PLACES.length - 1) / 2;
/** The signs hold still. One list, so that nothing is drawn again for it. */
const STILL = PLACES.map(() => -1);

const nearest = (near: readonly SharedValue<number>[]) => {
  'worklet';
  let most = 0;
  for (let i = 0; i < near.length; i += 1) most = Math.max(most, near[i].value);
  return most;
};

const Name = memo(function Name({ item, index, left, top, width, height, open, near, sent, reachable, onChoose, onPoint }: {
  item: LampItem;
  index: number;
  left: number;
  top: number;
  /** The room for the name and, under it, the sign drawn at the end of its road. */
  width: number;
  height: number;
  open: SharedValue<number>;
  near: readonly SharedValue<number>[];
  sent: SharedValue<number>;
  reachable: boolean;
  onChoose: (index: number) => void;
  onPoint: (index: number) => void;
}) {
  const { colors } = useTheme();
  const own = near[index];
  // The nearest names come first. Once a place is chosen its own name stays last.
  const shown = useDerivedValue(() => {
    const told = Math.min(1, Math.max(0, open.value * 1.7 - 0.35 - Math.abs(index - MIDDLE) * 0.06));
    const come = sent.value === index ? Math.min(1, open.value * 1.6) : told * (sent.value >= 0 ? open.value : 1);
    return come * (1 - Math.max(0, nearest(near) - own.value) * 0.42);
  });
  const look = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ scale: 1 + Math.max(0, own.value) * 0.12 }] }));
  // It grows from its own middle, with the rings the shader draws round it.
  const faceLook = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ scale: 1 + Math.max(0, own.value) * 0.1 }] }));
  // At rest a name is the same gold as the roads. As the light comes to it, it is lit.
  const gold = colors.accent;
  const bright = colors.text;
  const lineLook = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, own.value)) }));
  const ink = useAnimatedStyle(() => ({ color: interpolateColor(own.value, [0, 1], [gold, bright]) }));
  return (
    <>
    {item.face ? (
      <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.face, { left: left - FACE_SIZE / 2, top: top + SIGN_DROP - FACE_SIZE / 2 }, faceLook]}>
        <ProfileAvatar size={FACE_SIZE} />
      </Animated.View>
    ) : null}
    <Animated.View style={[styles.name, { left: left - width / 2, top: top + PLACE_FOOT - height, width, height }, look]}>
      <PressScale
        activeOpacity={PressOpacity.none}
        accessible={reachable}
        importantForAccessibility={reachable ? 'yes' : 'no'}
        accessibilityRole="button"
        accessibilityState={{ selected: item.lit }}
        accessibilityLabel={item.accessibilityLabel}
        accessibilityHint={item.line}
        accessibilityShowsLargeContentViewer
        accessibilityLargeContentTitle={item.label}
        testID={item.testID}
        onPressIn={() => onPoint(index)}
        onPress={() => onChoose(index)}
        style={styles.touch}
      >
        <View pointerEvents="none" style={styles.nameInside}>
          {/* Told only as the light comes to it, so the open lamp stays quiet. */}
          {item.line ? (
            <Animated.View style={[styles.nameLine, lineLook]}>
              <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={TextCap.label} style={[styles.nameLineText, { color: colors.textMuted }]}>{item.line}</Text>
            </Animated.View>
          ) : null}
          <AnimatedText numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={TextCap.control} style={[styles.nameText, ink]}>
            {item.label}
          </AnimatedText>
        </View>
      </PressScale>
    </Animated.View>
    </>
  );
});

/**
 * The one light at the foot of the page that leads to every place in the app.
 * Hold it and slide: a road lights up under the finger, and letting go goes
 * there. A quick flick is enough, and so is a tap on it and then on a name.
 * It is drawn in one pass, and the finger is followed without leaving the UI
 * thread.
 */
export function Lamp({ items, lane, quiet, gone, opens = false, onRect }: {
  items: readonly LampItem[];
  /** The part of the window it stands in the middle of: one page of an open folding phone. */
  lane: { left: number; width: number };
  /** Someone is reading: it sinks to the foot of the page and dims. */
  quiet: boolean;
  /** Something else stands where it does. It leaves and comes back at once. */
  gone: boolean;
  /** Its places come up by themselves, once each time this turns true. */
  opens?: boolean;
  /** Where the lamp and its label are on screen, for the first-run tour. */
  onRect: (rect: { x: number; y: number; width: number; height: number }) => void;
}) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const insets = useSafeAreaInsets();
  const { width, height, fontScale } = useWindowDimensions();
  const atX = lane.left + lane.width / 2;
  const atY = height - Math.max(insets.bottom, Spacing['2']) - LAMP_RISE;
  // Where nothing lies under the app, it sinks less and stays whole.
  const sink = Math.min(LAMP_SINK, height - atY - Size.touch / 2);
  const fieldTop = Math.max(0, atY - LAMP_REACH);
  const places = useMemo(
    () => lampPlaces(lane.width, atY - insets.top, Math.min(fontScale, TextCap.control)),
    [atY, fontScale, insets.top, lane.width],
  );

  const [isOpen, setIsOpen] = useState(false);
  const lit = items.findIndex((item) => item.lit);
  // The tour of Today lays its own veil under the lamp, and its light has to reach it until it has gone out.
  const toured = useTodayTour((tour) => tour.on !== null && tour.on.leaving !== 'quick');
  const label = items[lit]?.label ?? '';

  // How far each part has come.
  const open = useSharedValue(0);
  const press = useSharedValue(0);
  // How far the lamp is warmed by a pointer over it, which a press adds to and falls back to.
  const warm = useSharedValue(0);
  const sunk = useSharedValue(quiet ? 1 : 0);
  const tour = useSharedValue(0);
  const x = useSharedValue(0);
  const up = useSharedValue(0);
  const near0 = useSharedValue(0);
  const near1 = useSharedValue(0);
  const near2 = useSharedValue(0);
  const near3 = useSharedValue(0);
  const near4 = useSharedValue(0);
  const near5 = useSharedValue(0);
  const near = useMemo(() => [near0, near1, near2, near3, near4, near5], [near0, near1, near2, near3, near4, near5]);
  // When the light came to each place, on the clock of the moving lines.
  const came = useSharedValue(PLACES.map(() => 0));
  const { clock, wake, rest } = useLampClock(reducedMotion);
  const cover = useSharedValue(0);
  const bloom = useSharedValue(1);
  const bloomX = useSharedValue(0);
  const bloomY = useSharedValue(0);
  // What the finger is doing.
  const opened = useSharedValue(false);
  const wasOpen = useSharedValue(false);
  const down = useSharedValue(false);
  /** A pointer has lit a place, so a click means it. */
  const pointed = useSharedValue(false);
  const slid = useSharedValue(false);
  const pick = useSharedValue(-1);
  const sent = useSharedValue(-1);
  const landedX = useSharedValue(0);
  const landedUp = useSharedValue(0);

  useEffect(() => loadLampSounds(), []);
  useEffect(() => { tour.value = withTiming(toured ? 1 : 0, LightMove.kindle); }, [tour, toured]);
  useEffect(() => { sunk.value = withSpring(quiet ? 1 : 0, LampMove.sink); }, [quiet, sunk]);
  useEffect(() => { onRect({ x: atX - LAMP_WIDTH / 2, y: atY - Size.touch / 2, width: LAMP_WIDTH, height: Size.touch + Spacing['5'] }); }, [atX, atY, onRect]);

  // The veil a chosen place opens from lifts once that place is there, or if it never comes.
  const waiting = useRef<ReturnType<typeof setTimeout> | null>(null);
  const uncover = useCallback(() => {
    if (waiting.current) clearTimeout(waiting.current);
    waiting.current = null;
    cover.value = withTiming(0, LightMove.gather);
  }, [cover]);
  useEffect(() => () => { if (waiting.current) clearTimeout(waiting.current); }, []);
  useEffect(() => {
    if (!waiting.current) return;
    const frame = requestAnimationFrame(uncover);
    return () => cancelAnimationFrame(frame);
  }, [lit, uncover]);

  // The places as they are now, so that a new list of them makes no new gestures.
  const latest = useRef(items);
  useEffect(() => { latest.current = items; }, [items]);
  const arrive = useCallback((index: number) => {
    const item = latest.current[index];
    if (!item) return uncover();
    if (waiting.current) clearTimeout(waiting.current);
    waiting.current = setTimeout(uncover, item.lit ? 0 : Hold.pause);
    item.onPress();
  }, [uncover]);

  const moves = useMemo(() => {
    const aim = (index: number) => {
      'worklet';
      if (index === pick.value) return;
      pick.value = index;
      // A sign still settling goes on from where it is.
      if (index >= 0 && near[index].value < 0.01) came.value = came.value.map((at, i) => (i === index ? clock.value : at));
      for (let i = 0; i < near.length; i += 1) near[i].value = withSpring(i === index ? 1 : 0, i === index ? LampMove.near : LampMove.leave);
      if (index >= 0) runOnJS(felt.near)(index);
      else runOnJS(felt.apart)();
    };
    const lead = (toX: number, toUp: number) => {
      'worklet';
      x.value = withSpring(toX, LampMove.follow);
      up.value = withSpring(toUp, LampMove.follow);
    };
    const light = () => {
      'worklet';
      if (opened.value) return;
      opened.value = true;
      sent.value = -1;
      pick.value = -1;
      wake();
      pointed.value = false;
      open.value = withSpring(1, LampMove.open);
      runOnJS(setIsOpen)(true);
      runOnJS(felt.open)();
    };
    const letBe = () => {
      'worklet';
      if (!opened.value) return;
      aim(-1);
      lead(0, 0);
      opened.value = false;
      open.value = withSpring(0, LampMove.close);
      runOnJS(setIsOpen)(false);
      runOnJS(felt.close)();
      rest();
    };
    const choose = (index: number) => {
      'worklet';
      if (!opened.value || sent.value >= 0) return;
      aim(index);
      sent.value = index;
      opened.value = false;
      const end = lightOn(places[index], 1000);
      lead(end.x, end.up);
      open.value = withSpring(0, LampMove.close);
      runOnJS(setIsOpen)(false);
      runOnJS(felt.choose)(index);
      // The page is covered first, so one place never cuts to the next in plain sight.
      cover.value = withTiming(1, Move.answer, () => {
        'worklet';
        bloomX.value = atX + x.value;
        bloomY.value = atY - fieldTop - up.value;
        bloom.value = 0;
        bloom.value = withTiming(1, LampMove.bloom);
        // The light has gone out over the page. The lamp has its own again.
        x.value = 0;
        up.value = 0;
        pick.value = -1;
        for (let i = 0; i < near.length; i += 1) near[i].value = withSpring(0, LampMove.near);
        rest();
        runOnJS(arrive)(index);
      });
    };
    /** The finger, from the lamp: right, up. */
    const slide = (toX: number, toUp: number) => {
      'worklet';
      // Something has closed it under the finger.
      if (!opened.value) return;
      const index = placeUnder(toX, toUp, places, pick.value);
      aim(index);
      if (index < 0) return lead(toX * 0.7, Math.max(0, toUp) * 0.7);
      const spot = lightOn(places[index], Math.max(0, Math.sqrt(toX * toX + toUp * toUp) - 6));
      lead(spot.x, spot.up);
    };
    const settle = () => {
      'worklet';
      if (pick.value >= 0) choose(pick.value);
      else letBe();
    };
    /** The pointer has left the places: nothing is chosen, and the roads stay open. */
    const drift = () => {
      'worklet';
      pointed.value = false;
      if (!opened.value) return;
      aim(-1);
      lead(0, 0);
    };
    /** A pointer, from the lamp, with nothing pressed. */
    const hover = (toX: number, toUp: number) => {
      'worklet';
      if (placeOver(toX, toUp, places, pick.value) < 0) return drift();
      pointed.value = true;
      slide(toX, toUp);
    };
    const click = () => {
      if (pointed.value) settle();
      else letBe();
    };
    return { aim, light, letBe, choose, slide, settle, drift, hover, click };
  }, [arrive, atX, atY, bloom, bloomX, bloomY, came, clock, cover, fieldTop, near, open, opened, pick, places, pointed, rest, sent, up, wake, x]);

  // Held: it answers as the finger lands, before anyone knows if this is a tap or a slide.
  const held = useMemo(() => {
    const follow = (atXNow: number, atYNow: number) => {
      'worklet';
      const goneX = atXNow - landedX.value;
      const goneY = atYNow - landedUp.value;
      if (!slid.value && goneX * goneX + goneY * goneY < LAMP_SLIDE * LAMP_SLIDE) return;
      slid.value = true;
      const finger = fingerFrom(atXNow - atX, atY - atYNow, landedX.value - atX, atY - landedUp.value);
      moves.slide(finger.x, finger.up);
    };
    return Gesture.Pan()
      .minDistance(0)
      .maxPointers(1)
      .shouldCancelWhenOutside(false)
      .onBegin((event) => {
        wasOpen.value = opened.value;
        slid.value = false;
        down.value = true;
        landedX.value = event.absoluteX;
        landedUp.value = event.absoluteY;
        press.value = withSpring(1, LampMove.press);
        moves.light();
      })
      .onUpdate((event) => follow(event.absoluteX, event.absoluteY))
      .onFinalize((event, done) => {
        down.value = false;
        press.value = withSpring(warm.value, LampMove.press);
        // The quickest flick is over before any of it was told, so its end counts too.
        if (done) follow(event.absoluteX, event.absoluteY);
        // The phone took the touch for something of its own, or a second finger came.
        if (event.state === State.CANCELLED || (slid.value && !done)) moves.letBe();
        else if (slid.value) moves.settle();
        else if (wasOpen.value) moves.letBe();
      });
  }, [atX, atY, down, landedUp, landedX, moves, opened, press, slid, warm, wasOpen]);

  // Opened with a tap, a finger may also slide anywhere on the page.
  const across = useMemo(() => Gesture.Pan()
    .enabled(isOpen)
    .minDistance(LAMP_SLIDE)
    .maxPointers(1)
    .onUpdate((event) => moves.slide(event.absoluteX - atX, atY - event.absoluteY))
    .onEnd((_event, done) => { if (done) moves.settle(); else moves.letBe(); }), [atX, atY, isOpen, moves]);

  // A trackpad or mouse has no finger down: the light follows the pointer, and a click chooses.
  const overPlaces = useMemo(() => Gesture.Simultaneous(across, Gesture.Hover()
    .enabled(isOpen)
    .onUpdate((event) => moves.hover(event.absoluteX - atX, atY - event.absoluteY))
    .onFinalize(() => moves.drift())), [across, atX, atY, isOpen, moves]);
  const overLamp = useMemo(() => Gesture.Simultaneous(held, Gesture.Hover()
    .onBegin(() => {
      warm.value = LAMP_WARM;
      // A press shows in full until it lifts, then leaves this warmth.
      if (!down.value) press.value = withSpring(LAMP_WARM, LampMove.press);
    })
    .onFinalize(() => {
      warm.value = 0;
      if (!down.value) press.value = withSpring(0, LampMove.press);
    })), [down, held, press, warm]);

  const close = moves.letBe;
  const toggle = () => { if (isOpen) close(); else moves.light(); };
  useEffect(() => { if (gone && isOpen) close(); }, [close, gone, isOpen]);
  const showItself = useRef(moves.light);
  useEffect(() => { showItself.current = moves.light; }, [moves]);
  useEffect(() => { if (opens) showItself.current(); }, [opens]);
  useEffect(() => {
    if (!isOpen) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
    return () => back.remove();
  }, [close, isOpen]);

  const seconds = useDerivedValue(() => {
    if (gone) return 0;
    const resting = open.value < 0.002 && press.value < 0.002 && bloom.value >= 1;
    return (inSteps(clock.value, resting ? LampMove.rest : Flow.frame) / 1000) * Flow.pace;
  });
  // For how long the light has been at each place. At rest this never changes, so the lamp is only drawn for its breath.
  const since = useDerivedValue(() => (reducedMotion || open.value < 0.002 ? STILL
    : came.value.map((at) => Math.max(0, clock.value - at) / 1000)));
  const ends = useMemo(() => places.flatMap((place) => [place.x, place.up]), [places]);
  const uniforms = useDerivedValue(() => {
    const opening = Math.min(1, Math.max(0, open.value));
    const low = Math.max(0, sunk.value) * (1 - opening);
    return {
      u_at: [atX, atY - fieldTop + sink * low],
      u_open: opening,
      u_press: Math.max(0, press.value),
      u_quiet: low,
      u_tour: tour.value,
      u_read: lampRead.value || lampHeard.value,
      u_light_at: [x.value, up.value],
      u_to: ends,
      u_near: near.map((one) => Math.max(0, one.value)),
      u_since: since.value,
      u_here: lit,
      u_bloom: [bloomX.value, bloomY.value, bloom.value],
    };
  });

  // Laid on the whole page; the light's own field adds the rest around the roads.
  const veil = useAnimatedStyle(() => ({ opacity: Math.max(Math.min(1, Math.max(0, open.value) * 1.35) * Veil.glass, cover.value) }));
  // What stands beside the lamp gives way to the places.
  const besideLook = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, Math.max(0, open.value) * 2.2) }));
  const labelLook = useAnimatedStyle(() => ({ opacity: (1 - Math.min(1, Math.max(0, open.value) * 2.2)) * (1 - Math.min(1, Math.max(0, sunk.value))) }));

  return (
    <View
      testID="lamp"
      pointerEvents={gone ? 'none' : 'box-none'}
      accessibilityElementsHidden={gone}
      importantForAccessibility={gone ? 'no-hide-descendants' : 'auto'}
      accessibilityViewIsModal={isOpen}
      onAccessibilityEscape={close}
      style={[StyleSheet.absoluteFill, gone && styles.gone]}
    >
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }, veil]} />
      <View pointerEvents="none" style={[styles.field, { top: fieldTop }]}>
        <LightField effect={lampEffect()} width={width} height={height - fieldTop} seconds={seconds} uniforms={uniforms} />
      </View>

      <Animated.View pointerEvents={isOpen || gone ? 'none' : 'box-none'} style={[StyleSheet.absoluteFill, besideLook]}>
        <PartBesideLamp />
      </Animated.View>

      <GestureDetector gesture={overPlaces}>
        <View
          pointerEvents={isOpen ? 'auto' : 'none'}
          accessibilityElementsHidden={!isOpen}
          importantForAccessibility={isOpen ? 'auto' : 'no-hide-descendants'}
          style={StyleSheet.absoluteFill}
        >
          {/* A click goes to the place its pointer has lit. A finger's tap, or a click far from the names, closes. */}
          <TapAway testID="lamp-away" onPress={moves.click} />
          {PLACES.map((index) => (items[index] ? (
            <Name
              key={items[index].key}
              item={items[index]}
              index={index}
              left={atX + places[index].x}
              top={atY - places[index].up}
              {...placeRoom(places, index)}
              open={open}
              near={near}
              sent={sent}
              reachable={isOpen}
              onChoose={moves.choose}
              onPoint={moves.aim}
            />
          ) : null))}
        </View>
      </GestureDetector>

      <Animated.View pointerEvents="none" style={[styles.label, { left: atX - LAMP_WIDTH, top: atY + Spacing['5'] }, labelLook]}>
        <Text numberOfLines={1} maxFontSizeMultiplier={TextCap.label} style={[styles.labelText, { color: colors.accent }]}>{label}</Text>
      </Animated.View>

      <GestureDetector gesture={overLamp}>
        <View
          testID="lamp-light"
          accessible
          accessibilityRole="button"
          accessibilityLabel={isOpen ? 'Close places' : 'Places'}
          accessibilityValue={{ text: label }}
          accessibilityHint={isOpen ? undefined : 'Shows every place in Unfold'}
          accessibilityState={{ expanded: isOpen }}
          // Each place is also one action away, without opening the lamp.
          accessibilityActions={[...(Platform.OS === 'android' ? [{ name: 'activate' }] : []), ...items.map((item) => ({ name: item.key, label: item.line ? `${item.label}, ${item.line}` : item.label }))]}
          onAccessibilityTap={toggle}
          accessibilityShowsLargeContentViewer
          accessibilityLargeContentTitle={label}
          onAccessibilityAction={(event) => {
            const name = event.nativeEvent.actionName;
            if (name === 'activate') return toggle();
            if (isOpen) close();
            useTodayTour.getState().lampDid('choose');
            items.find((item) => item.key === name)?.onPress();
          }}
          style={[styles.lamp, quiet && !isOpen
            ? { left: atX - Size.touch, top: atY + sink - Size.touch / 2, width: Size.touch * 2, height: Size.touch }
            : { left: atX - LAMP_WIDTH / 2, top: atY - LAMP_RISE, width: LAMP_WIDTH, height: height - atY + LAMP_RISE - Spacing['2'] }]}
        />
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  gone: { opacity: 0 },
  field: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  lamp: { position: 'absolute' },
  label: { position: 'absolute', width: LAMP_WIDTH * 2, alignItems: 'center' },
  labelText: { ...Type.block.title.subhead, letterSpacing: Tracking.wide },
  face: { position: 'absolute' },
  name: { position: 'absolute' },
  touch: { flex: 1 },
  // The sign under it is drawn with the roads. In a short window a name may rise past its
  // touch, which ends where the next place begins, rather than shrink to fit inside it.
  nameInside: { position: 'absolute', left: 0, right: 0, bottom: SIGN_HEIGHT, alignItems: 'center' },
  // Only one is lit at a time, so it may reach past its name's room.
  nameLine: { alignSelf: 'stretch', marginHorizontal: -Spacing['6'], alignItems: 'center' },
  nameLineText: { ...Type.line.text.xs, textAlign: 'center' },
  nameText: { ...Type.block.title.lg, letterSpacing: Tracking.wide, textAlign: 'center' },
});
