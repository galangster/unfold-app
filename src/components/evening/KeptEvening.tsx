import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LightField } from '@/components/light/LightField';
import { LightWords } from '@/components/light/LightWords';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { TapAway } from '@/components/ui/TapAway';
import { KeptWords } from '@/constants/light';
import { Spacing } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { Veil } from '@/constants/tint';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive, Leave } from '@/lib/arrive';
import { eveningPage, glideAt, type Box, type EveningAnswer, type EveningPage } from '@/lib/evening-sky';
import type { EveningLight, EveningVerse } from '@/lib/evening-words';
import { Touch } from '@/lib/haptics';
import { AlwaysDarkTheme, useTheme } from '@/lib/theme';
import { useReadingFont } from '@/lib/useReadingFont';
import { EVENING_LABEL, EVENING_NAME, eveningType, LABEL_ROOM, NAME_SHRINKS, nameGrows, nameUnder, VERSE_COLUMN } from './evening-type';
import { keptSkyEffect } from './kept-shader';
import { useEveningSky, type EveningSky } from './useEveningSky';
import { useEveningSound } from './useEveningSound';

/** What is being said: the first words, one of the five, the verse, goodnight. */
type Saying = 'opening' | number | 'verse' | 'goodnight';

export interface KeptEveningProps {
  /** The reader's first name, if there is one. */
  name?: string;
  /** What the evening looks back on. */
  about?: string;
  /** Tonight's five, or null while they are on their way. */
  lights: readonly EveningLight[] | null;
  verse: EveningVerse | null;
  /** What already stands at the foot of the page, such as the player (points). */
  foot?: number;
  /** Music, at the top of the page. */
  music?: ReactNode;
  /** The words don't fit this page at any size. */
  onTooLong: () => void;
  onBack: () => void;
  /** Goodnight was said. False if the evening can't end yet. */
  onGoodnight: () => boolean;
  /** A touch on the black page. */
  onLeave: () => void;
}

/** The end of the day: five lights from it, lifted one by one into a sky that turns. It is night in every theme. */
export function KeptEvening(props: KeptEveningProps) {
  return <AlwaysDarkTheme><Evening {...props} /></AlwaysDarkTheme>;
}

const at = ({ x, y, width, height }: Box) => ({ position: 'absolute' as const, left: x, top: y, width, height });

/** One thing after another, and nothing once the page is gone. */
function useLater() {
  const waiting = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const all = waiting.current;
    return () => all.forEach(clearTimeout);
  }, []);
  return useCallback((ms: number, then: () => void) => {
    const timer = setTimeout(() => {
      waiting.current.delete(timer);
      then();
    }, ms);
    waiting.current.add(timer);
    return () => {
      clearTimeout(timer);
      waiting.current.delete(timer);
    };
  }, []);
}

function Evening({ name, about, lights, verse, foot = 0, music, onTooLong, onBack, onGoodnight, onLeave }: KeptEveningProps) {
  const { colors } = useTheme();
  const readingFont = useReadingFont();
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { reducedMotion: still } = useAccessibleAnimation();
  const page = useMemo(() => eveningPage({ width, height, insets, foot }), [foot, height, insets, width]);
  const [saying, setSaying] = useState<Saying>('opening');
  const [gone, setGone] = useState<readonly number[]>([]);
  const [asking, setAsking] = useState(false);
  const [gathering, setGathering] = useState(false);
  const [ending, setEnding] = useState(false);
  const [black, setBlack] = useState(false);
  const later = useLater();
  const sound = useEveningSound();

  const fits = useMemo(
    () => (lights && verse ? eveningType({ lights, verse, box: page.words, fontScale }) : null),
    [fontScale, lights, page.words, verse],
  );
  const ready = lights !== null && verse !== null;
  // A fold or the player can take some of the room later. Where nothing fits any more, a page that has begun keeps the size it had.
  const [faces, setFaces] = useState(fits);
  if (fits && (fits.prayer !== faces?.prayer || fits.verse !== faces.verse)) setFaces(fits);
  const tooLong = ready && !fits && (saying === 'opening' || !faces);
  useEffect(() => { if (tooLong) onTooLong(); }, [onTooLong, tooLong]);

  const asked = useRef(() => {});
  /** Says what to do, after a while in which nobody did it. */
  const askAfter = useCallback((ms: number) => {
    asked.current();
    setAsking(false);
    asked.current = later(ms, () => setAsking(true));
  }, [later]);

  /** The lights in the order they were let go. */
  const order = useRef<number[]>([]);
  const onAnswers = (answers: EveningAnswer[]) => {
    for (const { kind, light } of answers) {
      if (kind === 'take') {
        asked.current();
        setAsking(false);
        Touch.soft();
        sound.take();
      } else if (kind === 'back') askAfter(KeptWords.opens);
      else if (kind === 'go') {
        order.current.push(light);
        asked.current();
        setAsking(false);
        Touch.press();
        sound.go(order.current.length - 1);
        setSaying(light);
        setGone((before) => [...before, light]);
        sky.asks.hush(1);
        if (order.current.length < page.rests.length) askAfter(KeptWords.asksAgain);
        else {
          const words = lights?.[light]?.words.split(' ').length ?? 0;
          later(Math.max(KeptWords.verse.least, words * KeptWords.verse.word), () => {
            setSaying('verse');
            sky.asks.turn();
            sound.verse();
            later(KeptWords.goodnight, () => setEnding(true));
          });
        }
      } else {
        Touch.lit();
        sound.kept(order.current.indexOf(light));
      }
    }
  };
  const open = saying === 'opening' || typeof saying === 'number';
  const sky = useEveningSky({ page, still, enabled: open && ready, onAnswers });

  // The first words stand in quiet too.
  useEffect(() => { sky.asks.hush(0.7); }, [sky.asks]);
  useEffect(() => {
    if (!ready) return later(KeptWords.gathers, () => setGathering(true));
    setGathering(false);
    sky.asks.show();
    askAfter(KeptWords.asks);
    return undefined;
  }, [askAfter, later, ready, sky.asks]);

  const goodnight = () => {
    if (saying === 'goodnight' || !onGoodnight()) return;
    Touch.soft();
    setSaying('goodnight');
    setEnding(false);
    sky.asks.sleep();
    sound.night();
    later(KeptWords.night, () => setBlack(true));
  };

  const night = saying === 'goodnight';
  const line = gathering && saying === 'opening' ? 'Gathering your day' : asking && open ? (gone.length ? 'And another' : 'Lift one up, and let it go') : null;
  const effect = keptSkyEffect();
  return (
    <View style={[styles.fill, { backgroundColor: night ? colors.backgroundPure : colors.background }]} testID="kept-evening" onAccessibilityEscape={onBack}>
      <StatusBar style="light" hidden={night} animated />
      <GestureDetector gesture={sky.gesture}>
        <View style={styles.fill} collapsable={false}>
          <LightField effect={effect} width={width} height={height} seconds={sky.seconds} uniforms={sky.uniforms} />
          {lights?.map((light, index) => (
            <Label key={index} index={index} name={nameUnder(light, page.label.width, fontScale)} page={page} sky={sky} gone={gone.includes(index)} onLift={() => sky.asks.send(index)} />
          ))}
          <Words box={page.words} aside={page.aside} saying={black ? 'nothing' : saying} still={still}>
            {saying === 'opening' ? (
              <>
                <LightWords header text={name ? `The day is winding down, ${name}.` : 'The day is winding down.'} delay={KeptWords.opens} style={styles.opening} />
                {about ? <Fading still={still} delay={KeptWords.opens * 2}><Text maxFontSizeMultiplier={TextCap.body} numberOfLines={2} style={[styles.about, { color: colors.textMuted }]}>{`Looking back on “${about}”`}</Text></Fading> : null}
              </>
            ) : null}
            {typeof saying === 'number' && lights && faces ? (
              <>
                <Fading still={still} delay={KeptWords.follows}><Text maxFontSizeMultiplier={TextCap.body} numberOfLines={1} style={[EVENING_LABEL, styles.over, { color: colors.accent }]}>{lights[saying].title}</Text></Fading>
                <LightWords text={lights[saying].words} delay={KeptWords.follows} style={[faces.prayer, styles.middle]} testID="kept-words" />
              </>
            ) : null}
            {saying === 'verse' && verse && faces ? (
              <>
                <LightWords text={verse.text} delay={KeptWords.follows} style={[faces.verse, { fontFamily: readingFont.body }, styles.verse]} testID="kept-verse" />
                <Fading still={still} delay={KeptWords.opens * 2}><Text maxFontSizeMultiplier={TextCap.body} style={[EVENING_LABEL, styles.under, { color: colors.accent }]}>{verse.reference}</Text></Fading>
              </>
            ) : null}
            {night && !black ? <LightWords header text={name ? `Goodnight, ${name}.` : 'Goodnight.'} delay={KeptWords.opens} style={styles.opening} testID="kept-goodnight" /> : null}
          </Words>
          {line ? (
            <Animated.View key={line} pointerEvents="none" entering={still ? undefined : Arrive.linger()} exiting={still ? undefined : Leave.hush()} style={[at(page.hint), styles.hint]}>
              <Text maxFontSizeMultiplier={TextCap.control} numberOfLines={1} adjustsFontSizeToFit style={[Type.line.medium.subhead, { color: colors.text, opacity: Veil.dense }]}>{line}</Text>
            </Animated.View>
          ) : null}
        </View>
      </GestureDetector>
      {ending ? (
        <Animated.View entering={still ? undefined : Arrive.linger()} exiting={still ? undefined : Leave.hush()} pointerEvents="box-none" style={[styles.end, { left: page.hint.x, width: page.hint.width, bottom: height - page.hint.y - page.hint.height }]}>
          <Button variant="soft" size="lg" shape="rounded" haptic={false} label="Goodnight" onPress={goodnight} style={styles.goodnight} testID="kept-end" />
        </Animated.View>
      ) : null}
      {night ? (
        <TapAway disabled={!black} onPress={onLeave} label="Back to Today" testID="kept-black" />
      ) : (
        <Animated.View exiting={still ? undefined : Leave.hush()} pointerEvents="box-none" style={[styles.top, { top: insets.top, left: insets.left, right: insets.right }]}>
          <ScreenHeader spansPages onBack={onBack} right={music} />
        </Animated.View>
      )}
    </View>
  );
}

/** The words of the evening, one set at a time: the old ones go as the new ones come up in the light. */
function Words({ box, aside, saying, still, children }: { box: Box; aside: boolean; saying: Saying | 'nothing'; still: boolean; children: ReactNode }) {
  return (
    <View pointerEvents="none" style={at(box)}>
      <Animated.View key={saying} exiting={still ? undefined : Leave.hush()} style={[StyleSheet.absoluteFill, styles.words, aside && styles.aside]}>
        {children}
      </Animated.View>
    </View>
  );
}

function Fading({ delay, still, children }: { delay: number; still: boolean; children: ReactNode }) {
  return <Animated.View entering={still ? undefined : Arrive.linger(delay)}>{children}</Animated.View>;
}

/** What a light is, under it, until it is lifted. For a switch or voice control it is also the way to lift it. */
function Label({ index, name, page, sky, gone, onLift }: { index: number; name: string; page: EveningPage; sky: EveningSky; gone: boolean; onLift: () => void }) {
  const { colors } = useTheme();
  const { state } = sky;
  const shown = useAnimatedStyle(() => {
    const light = state.value.lights[index];
    return { opacity: glideAt(light.comes, state.value.t) * Math.max(0, 1 - light.away * 1.6) };
  });
  const rest = page.rests[index];
  return (
    <Animated.View
      accessible={!gone}
      accessibilityElementsHidden={gone}
      importantForAccessibility={gone ? 'no-hide-descendants' : 'yes'}
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityHint="Lifts it up and lets it go"
      accessibilityActions={LIFT}
      onAccessibilityAction={onLift}
      onAccessibilityTap={onLift}
      testID={`kept-light-${index}`}
      style={[styles.label, { left: rest.x - page.label.width / 2, top: rest.y + page.label.top, width: page.label.width }, shown]}
    >
      <Text maxFontSizeMultiplier={nameGrows(page.label.width)} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={NAME_SHRINKS} style={[EVENING_NAME, styles.labelText, { color: colors.textMuted }]}>{name}</Text>
    </Animated.View>
  );
}
const LIFT = [{ name: 'activate' }];

const styles = StyleSheet.create({
  fill: { flex: 1 },
  words: { alignItems: 'center' },
  aside: { justifyContent: 'center' },
  opening: { ...Type.block.title.hero, textAlign: 'center' },
  about: { ...Type.block.text.subhead, textAlign: 'center', marginTop: Spacing['3'] },
  over: { textAlign: 'center', height: LABEL_ROOM },
  under: { textAlign: 'center', marginTop: Spacing['4'] },
  middle: { textAlign: 'center' },
  verse: { textAlign: 'center', maxWidth: VERSE_COLUMN },
  hint: { alignItems: 'center', justifyContent: 'center' },
  end: { position: 'absolute', alignItems: 'center' },
  goodnight: { minWidth: 176 },
  top: { position: 'absolute' },
  label: { position: 'absolute', alignItems: 'center' },
  labelText: { textAlign: 'center' },
});
