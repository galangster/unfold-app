import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useIsFocused, useRouter } from 'expo-router';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ExclusiveOfferSheet } from '@/components/ExclusiveOfferSheet';
import { Unveil } from '@/components/light/Unveil';
import { usePathFootLane, usePathPage } from '@/components/series/land-page';
import { PATH_FOOT, PathFoot } from '@/components/series/PathFoot';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { alpha } from '@/components/ui/utils';
import { Narrative } from '@/constants/animations';
import { Radius } from '@/constants/radius';
import { Measure, Page, Size, Spacing } from '@/constants/spacing';
import { Veil } from '@/constants/tint';
import { Type, Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useAppForegrounded } from '@/hooks/useAppForegrounded';
import { useCreationGate } from '@/hooks/useCreationGate';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { useBeforeNewSeries } from '@/hooks/useStartNewSeries';
import { Leave } from '@/lib/arrive';
import { isFirstDaysSeries, namesNextPick } from '@/lib/auto-trial-series';
import { trackAutoTrialPickStartTapped } from '@/lib/auto-trial-telemetry';
import { DOORS } from '@/lib/doors/catalog';
import { useYearChoice } from '@/lib/church-year-choice';
import { doorReader } from '@/lib/doors/reader';
import { TowerScene } from '@/lib/doors/scene';
import { DOOR_SOUNDS } from '@/lib/doors/sounds';
import { suggestDoors, type SuggestedDoor } from '@/lib/doors/suggest';
import { Touch } from '@/lib/haptics';
import { leavePath } from '@/lib/path-handover';
import { landFor } from '@/lib/path-land';
import { pathSounds } from '@/lib/path-sounds';
import { getCurrentDevotional } from '@/lib/home-devotional-state';
import { useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { DoorStage } from './DoorStage';
import { EveryDoor } from './EveryDoor';

/** A finger that hardly moved meant a place, not a turn (pt). */
const MEANT_TO_TURN = 6;
/** The page is wide enough for the words to stand beside the tower. */
const isWide = (width: number, height: number) => width > height * 1.05;
/** Where the tower stands then. */
const BESIDE = 0.66;
/** How much of the chord is there before a door, and once it is open. */
const FULLER = { doors: 0.2, open: 0.34 } as const;

interface Tower { doors: readonly SuggestedDoor[]; every: boolean; scene: TowerScene }

/**
 * A tower with a door on each side, picked for this reader. They turn it by
 * hand and face one door at a time, as in a small world of stone. A door opens
 * the way its verse has it, and the land behind it is the one their next series
 * is made in: they walk through, and `/new-series` goes on from there.
 *
 * "I am the door. If anyone enters through Me, he will be saved. He will come
 * in and go out and find pasture" (John 10:9).
 */
export function Doors({ from }: {
  /** They come back out through this door. */
  from?: string;
}) {
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { reducedMotion, exiting } = useAccessibleAnimation();
  const { policy, decide, gate, showExclusiveOffer, dismissOffer, handleOfferVerifiedExit } = useCreationGate();
  const before = useBeforeNewSeries(gate);

  // ── Which doors ──
  const [reader] = useState(() => doorReader(useUnfoldStore.getState(), useYearChoice.getState().keep));
  const [yours] = useState(() => suggestDoors(reader, new Date()));
  const [{ goesOn, picked }] = useState(() => {
    const { devotionals, currentDevotionalId } = useUnfoldStore.getState();
    const current = getCurrentDevotional(devotionals, currentDevotionalId);
    return { goesOn: isFirstDaysSeries(current), picked: namesNextPick(current) };
  });

  // ── Where everything stands ──
  const page = usePathPage();
  const wide = isWide(width, height);
  const middleLane = usePathFootLane();
  const lane = useMemo(() => (wide ? { marginLeft: Math.max(Page.gutter, width * 0.07) + insets.left, width: Math.min(Measure.panel, width * 0.36) } : middleLane), [insets.left, middleLane, wide, width]);
  const [heading, setHeading] = useState<number>(Typography.onboardingHeadline.lineHeight);
  /** The words over the tower, which are a whole verse once a door is open. */
  const [above, setAbove] = useState<number>(heading);
  const [words, setWords] = useState(0);
  const room = useMemo(() => ({
    page,
    // A closed iPhone Duo keeps a strip for its clock, and the door stands over its words and button beside it.
    middle: wide ? width * BESIDE : (width + insets.left - insets.right) / 2,
    top: insets.top + (wide ? Spacing[4] : Size.action + heading + Spacing[2]),
    bottom: height - insets.bottom - (wide ? Spacing[16] : PATH_FOOT + words),
  }), [heading, height, insets.bottom, insets.left, insets.right, insets.top, page, wide, width, words]);

  // ── The tower ──
  const arrived = useRef(() => {});
  const [start] = useState(() => {
    const at = yours.findIndex(({ place }) => place === from);
    const inAll = DOORS.findIndex(({ place }) => place === from);
    return at < 0 && inAll >= 0 ? { doors: DOORS, first: inAll } : { doors: yours, first: Math.max(0, at) };
  });
  const [index, setIndex] = useState(start.first);
  const [stage, setStage] = useState<'doors' | 'open' | 'through'>('doors');
  const [choosing, setChoosing] = useState(false);
  const build = (doors: readonly SuggestedDoor[], first: number, approach: 'far' | 'near'): Tower => {
    const scene = new TowerScene(
      doors.map((door) => ({ place: door.place, land: landFor(door) })),
      room,
      {
        turned: (at) => {
          setIndex(at);
          Touch.select();
          pathSounds.step((at * 2) % 7);
        },
        through: () => arrived.current(),
      },
      reducedMotion,
      first,
    );
    scene.approach(approach);
    return { doors, every: doors.length > yours.length, scene };
  };
  const [tower, setTower] = useState(() => build(start.doors, start.first, from ? 'near' : 'far'));
  const { scene, doors, every } = tower;
  const show = (next: Tower) => {
    setChoosing(false);
    setStage('doors');
    setIndex(next.scene.index);
    setTower(next);
  };
  const said = useSharedValue(0);
  const door = doors[index];

  useEffect(() => scene.resize(room), [room, scene]);
  useEffect(() => { scene.setStill(reducedMotion); }, [reducedMotion, scene]);

  // Premium can open over the doors, and after a purchase they may stay under the app: they sound only while in front.
  const inFront = useIsFocused();
  const foregrounded = useAppForegrounded();
  const heard = inFront && foregrounded;
  useEffect(() => {
    if (!heard) return;
    pathSounds.hold();
    return () => pathSounds.letGo();
  }, [heard]);
  useEffect(() => { if (heard) pathSounds.ready(DOOR_SOUNDS[door.place]); }, [door.place, heard]);
  useEffect(() => { if (heard && stage !== 'through') pathSounds.follow(FULLER[stage]); }, [heard, stage]);

  // ── What can be done ──
  const walking = useRef(false);
  const open = () => {
    if (scene.stage !== 'doors') return;
    // The tower may still be turning: it is the door on its way to the front that opens.
    const opened = scene.open();
    const { place, words: verse, reference } = doors[opened];
    setIndex(opened);
    setStage('open');
    Touch.opens();
    pathSounds.strike(DOOR_SOUNDS[place]);
    AccessibilityInfo.announceForAccessibility(`${verse} ${reference}`);
  };
  const shut = () => {
    scene.shut();
    setStage('doors');
  };
  const walk = () => {
    if (walking.current || !scene.passable) return;
    if (picked) trackAutoTrialPickStartTapped({ gate_action: decide(), pick_source: door.theme && door.theme === reader.next?.theme ? 'stored' : 'suggested' });
    before(() => {
      if (walking.current || !scene.passable) return;
      walking.current = true;
      Touch.lit();
      pathSounds.land(landFor(door));
      setStage('through');
      scene.walk();
    });
  };
  useEffect(() => {
    arrived.current = () => {
      leavePath(scene.leave());
      router.replace({ pathname: '/new-series', params: { door: door.place } });
    };
  }, [door.place, router, scene]);
  const leave = useGuardedBack();
  const byWord = () => before(() => router.replace('/new-series'));

  const back = () => {
    if (choosing) setChoosing(false);
    else if (stage === 'open') shut();
    else if (stage === 'through') return;
    else if (every) show(build(yours, 0, 'near'));
    else leave();
  };
  const goBack = useRef(back);
  useEffect(() => { goBack.current = back; });
  useEffect(() => {
    if (!inFront) return;
    const pressed = BackHandler.addEventListener('hardwareBackPress', () => { goBack.current(); return true; });
    return () => pressed.remove();
  }, [inFront]);

  // ── By hand ──
  const turning = Gesture.Pan()
    .runOnJS(true)
    .enabled(stage === 'doors')
    .maxPointers(1)
    .activeOffsetX([-MEANT_TO_TURN, MEANT_TO_TURN])
    .onStart(() => scene.take())
    .onChange(({ changeX }) => scene.drag(changeX))
    .onFinalize(({ translationX }) => scene.letGo(translationX));
  const touching = Gesture.Tap()
    .runOnJS(true)
    .enabled(stage !== 'through')
    .onEnd(({ x }) => {
      const away = x - room.middle;
      // The door itself is as wide as a unit to each side of its middle.
      if (stage === 'open') walk();
      else if (Math.abs(away) < scene.unit) open();
      else scene.turn(away > 0 ? 1 : -1);
    });

  // ── Its words ──
  const told = useAnimatedStyle(() => ({ opacity: said.value }));
  const ground = [colors.background, alpha(colors.background, Veil.dense), alpha(colors.background, 0)] as const;
  const aligned = wide ? null : styles.centered;
  const opensPremium = policy === 'denied';
  const walkLabel = opensPremium ? (goesOn ? 'Keep going with Premium' : 'Start with Premium') : 'Walk through';
  const title = every ? 'Every door' : 'Doors for you';

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]} testID="doors">
      <DoorStage scene={scene} page={page} said={said} covered={choosing} />
      {/* While all twenty are shown, a screen reader finds only those. */}
      <View pointerEvents="box-none" importantForAccessibility={choosing ? 'no-hide-descendants' : 'auto'} style={StyleSheet.absoluteFill}>
        <GestureDetector gesture={Gesture.Race(turning, touching)}>
          <View
            style={StyleSheet.absoluteFill}
            accessible={stage === 'doors'}
            accessibilityRole="adjustable"
            accessibilityLabel={`Door to ${door.name}`}
            accessibilityValue={{ text: `${index + 1} of ${doors.length}` }}
            accessibilityHint="Swipe up or down to turn to another door"
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }]}
            onAccessibilityAction={({ nativeEvent: { actionName } }) => {
              if (actionName === 'activate') open();
              else scene.turn(actionName === 'increment' ? 1 : -1);
            }}
          />
        </GestureDetector>

        {stage === 'through' ? null : (
          <Animated.View exiting={exiting(Leave.quick())} pointerEvents="box-none" style={[StyleSheet.absoluteFill, { paddingTop: insets.top }]}>
            {wide ? (
              <LinearGradient pointerEvents="none" colors={ground} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.side, { width: lane.marginLeft + lane.width + Page.gutter }]} />
            ) : (
              <>
                <LinearGradient pointerEvents="none" colors={ground} locations={[0, 0.6, 1]} style={[styles.over, { height: insets.top + Size.action + above + Spacing[16] }]} />
                <LinearGradient pointerEvents="none" colors={[ground[2], alpha(colors.background, Veil.glass)]} style={[styles.under, { height: insets.bottom + PATH_FOOT + words + Spacing[4] }]} />
              </>
            )}
            <View style={wide ? { marginLeft: lane.marginLeft - Page.gutter } : null}>
              <ScreenHeader onBack={back} spansPages={wide} />
            </View>
            <View pointerEvents="none" onLayout={({ nativeEvent: { layout } }) => setAbove(layout.height)} style={wide ? lane : [styles.head, { marginLeft: insets.left, marginRight: insets.right }]}>
              {stage === 'open' ? (
                <Animated.View key="words" exiting={exiting(Leave.quick())}>
                  <Unveil stands text={door.words} after={Narrative.sweep} style={[Typography.onboardingHeadline, aligned, { color: colors.text }]} />
                </Animated.View>
              ) : (
                <Animated.View key="title" exiting={exiting(Leave.quick())} onLayout={({ nativeEvent: { layout } }) => setHeading(layout.height)}>
                  <Unveil stands text={title} after={from ? 0 : Narrative.sweep} style={[Typography.onboardingHeadline, aligned, { color: colors.text }]} />
                </Animated.View>
              )}
            </View>
          </Animated.View>
        )}

        {stage === 'through' ? null : (
          <PathFoot
            lane={lane}
            label={stage === 'open' ? walkLabel : 'Open this door'}
            onPress={stage === 'open' ? walk : open}
            over={(
              <View pointerEvents="none" style={styles.words} onLayout={({ nativeEvent: { layout } }) => setWords((most) => Math.max(most, layout.height))}>
                <Animated.View style={told}>
                  <Text style={[styles.name, aligned, { color: colors.text }]}>{door.name}</Text>
                  <Text style={[styles.reference, aligned, { color: colors.accent }]}>{door.reference}</Text>
                  <Text style={[styles.line, aligned, { color: colors.textMuted }]}>{door.why ?? door.line}</Text>
                </Animated.View>
                <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.places, wide ? null : styles.middle]}>
                  {stage === 'open' ? null : every ? (
                    <Text style={[styles.count, { color: colors.textMuted }]}>{`${index + 1} of ${doors.length}`}</Text>
                  ) : doors.map(({ place }, at) => (
                    <View key={place} style={[styles.dot, { backgroundColor: at === index ? colors.accent : alpha(colors.text, Veil.half) }]} />
                  ))}
                </View>
              </View>
            )}
            under={stage === 'open' ? <Button variant="ghost" quiet label="Back to the doors" onPress={shut} /> : (
              <>
                {every
                  ? <Button variant="ghost" quiet label="Back to yours" onPress={() => show(build(yours, 0, 'near'))} />
                  : <Button variant="ghost" quiet label="Every door" onPress={() => setChoosing(true)} />}
                <Button variant="ghost" quiet label="Choose a word instead" onPress={byWord} />
              </>
            )}
          />
        )}
      </View>

      {choosing ? <EveryDoor onBack={back} onChoose={(at) => show(build(DOORS, at, 'near'))} /> : null}
      {showExclusiveOffer ? <ExclusiveOfferSheet visible onDismiss={dismissOffer} onPurchaseSuccess={handleOfferVerifiedExit} surface="churned_sheet" context="churned" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden' },
  over: { position: 'absolute', top: 0, left: 0, right: 0 },
  under: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  side: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  head: { paddingHorizontal: Page.gutter },
  middle: { justifyContent: 'center' },
  centered: { textAlign: 'center' },
  words: { paddingBottom: Spacing[4] },
  name: { ...Type.block.title.hero },
  reference: { ...Type.block.medium.footnote, marginTop: Spacing[1] },
  line: { ...Type.read.text.subhead, marginTop: Spacing[1] },
  places: { flexDirection: 'row', alignItems: 'center', gap: Spacing['2.5'], minHeight: Spacing[6], marginTop: Spacing[2] },
  count: { ...Type.line.text.footnote },
  dot: { width: Spacing['1.5'], height: Spacing['1.5'], borderRadius: Radius.full },
});
