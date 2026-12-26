import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Share, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Gesture, GestureDetector, State } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HeldLight } from '@/components/light/HeldLight';
import { LightWords } from '@/components/light/LightWords';
import { calmly, share } from '@/components/light/sunrise';
import { canShrink, LiftedWords, sizeFor, SMALLEST_SIZE } from '@/components/share/LiftedWords';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { CloseButton } from '@/components/ui/CloseButton';
import { Ease } from '@/constants/animations';
import { PassLight } from '@/constants/light';
import { Measure, Page, Size, Spacing } from '@/constants/spacing';
import { TextCap, Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useBibleChapter } from '@/hooks/useBibleChapter';
import { Arrive } from '@/lib/arrive';
import { BIBLE_BOOKS, quoteVerses } from '@/lib/bible-constants';
import { resolveBibleReaderLocation } from '@/lib/bible-reader-params';
import { showDialog } from '@/lib/dialog';
import { Touch } from '@/lib/haptics';
import { firstName, lightLink, UNNAMED_KEY } from '@/lib/light-link';
import { logger } from '@/lib/logger';
import { mmkvStorage } from '@/lib/mmkv-storage';
import { dismissOr } from '@/lib/navigation';
import { passSound } from '@/lib/pass-sound';
import { useUnfoldStore } from '@/lib/store';
import { AlwaysDarkTheme, useTheme } from '@/lib/theme';

/** How many times the hand feels words go in, on the way up. */
const NOTCHES = 6;
const SENT = 'Your light is on its way.';
const COPIED = 'The link is copied.';
type Stage = 'held' | 'lifted' | 'sent' | 'copied';

/**
 * Sharing a verse: the reader lifts one light through its words, and they go
 * into it. The light is a link. It opens the verse in Unfold, or on the
 * website for someone without the app.
 */
export default function PassLightScreen() {
  // Dark in both themes: it is the first run's own light, and so is the page it opens.
  return <AlwaysDarkTheme><PassLightPage /></AlwaysDarkTheme>;
}

/** The verse at one size, unseen until the page finds that it fits. */
function WordsAtOneSize({ beside, top, fits, children }: { beside: { left: number; right: number }; top: number; fits: (tall: number) => boolean; children: ReactNode }) {
  const shown = useSharedValue(0);
  const showing = useAnimatedStyle(() => ({ opacity: shown.value }));
  return (
    <Animated.View
      pointerEvents="none"
      onLayout={({ nativeEvent: { layout } }) => {
        if (fits(layout.height)) shown.value = withTiming(1, { duration: PassLight.comes / 2, easing: Ease.glide });
      }}
      style={[styles.words, beside, { top }, showing]}
      testID="pass-light-words"
    >
      {children}
    </Animated.View>
  );
}

function PassLightPage() {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height, fontScale } = useWindowDimensions();
  // `text` and `translation` are the reader's own, for a picture of the verse.
  const params = useLocalSearchParams<{ bookId: string; chapter: string; verses: string; text: string; translation: string }>();
  const { bookId, chapter } = resolveBibleReaderLocation(params);
  const picked = useMemo(() => (params.verses ?? '').split(',').map(Number).filter((verse) => verse > 0), [params.verses]);
  const name = firstName(useUnfoldStore((state) => state.user?.name));
  const [unnamed, setUnnamed] = useState(() => mmkvStorage.getItem(UNNAMED_KEY) === '1');
  const from = unnamed ? '' : name;

  // The link opens the Berean Standard Bible, so those are the words that go into the light.
  const { data: verses, isError } = useBibleChapter({ bookId, chapter, translation: 'BSB', prefetch: false });
  const { text, reference, whole } = useMemo(() => {
    const words = new Map((verses ?? []).map((one) => [one.verse, one.text]));
    return {
      ...quoteVerses(BIBLE_BOOKS[bookId - 1].name, chapter, picked, (verse) => words.get(verse) ?? ''),
      whole: picked.length > 0 && picked.every((verse) => words.get(verse)),
    };
  }, [bookId, chapter, picked, verses]);

  const [stage, setStage] = useState<Stage>('held');
  // With large text on a small phone the foot of the page is tall, and the light waits above it.
  const [footHeight, setFootHeight] = useState(0);
  // No size of the verse left enough room in this window, so the lines around it stop growing too.
  const page = `${width} ${height} ${fontScale}`;
  const [tightPage, setTightPage] = useState('');
  const tight = tightPage === page;
  const top = height * PassLight.lifted;
  const aboveFoot = height - footHeight - PassLight.clear;
  // The way up stays long enough to lift the light along.
  const lowest = top + PassLight.reach;
  const rest = Math.max(lowest, Math.min(height * PassLight.rests, aboveFoot));
  const light = useSharedValue(rest);
  const strength = useSharedValue(0);
  const took = useSharedValue(rest);
  const notch = useSharedValue(0);
  /** The finger moved, so letting go near the start puts the light back and is no touch. */
  const strayed = useSharedValue(false);
  const taken = useDerivedValue(() => share(rest - light.value, PassLight.slack, rest - top));

  useEffect(() => {
    strength.value = withTiming(PassLight.waits, { duration: PassLight.comes, easing: Ease.glide });
    passSound.begin();
  }, [strength]);
  const went = useRef(false);
  const isOpen = useRef(true);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
      passSound.leave(went.current);
    };
  }, []);

  // Refs, since a second touch can come before the page is drawn again, and the page can change under the share sheet.
  const lifted = useRef(false);
  const restsAt = useRef(rest);
  // The window took another shape, as when a phone unfolds: the light goes to its new place.
  useEffect(() => {
    if (restsAt.current === rest) return;
    restsAt.current = rest;
    if (!lifted.current) light.value = withTiming(rest, { duration: PassLight.returns, easing: Ease.glide });
  }, [light, rest]);
  const goBack = useCallback(() => {
    lifted.current = false;
    light.value = withTiming(restsAt.current, { duration: PassLight.returns, easing: Ease.glide });
    strength.value = withTiming(PassLight.waits, { duration: PassLight.returns, easing: Ease.glide });
    setStage('held');
  }, [light, strength]);

  const offer = useCallback(async () => {
    const link = lightLink({ bookId, chapter, verses: picked, from });
    try {
      // As a link and not as words, so Messages shows its picture.
      const result = await Share.share(Platform.OS === 'ios' ? { url: link } : { message: link });
      if (!isOpen.current) return;
      if (result.action === Share.dismissedAction) {
        goBack();
        return;
      }
      went.current = true;
      const isCopied = result.activityType?.endsWith('CopyToPasteboard');
      setStage(isCopied ? 'copied' : 'sent');
      AccessibilityInfo.announceForAccessibility(isCopied ? COPIED : SENT);
      light.value = withTiming(-height * PassLight.beyond, { duration: PassLight.leaves, easing: Ease.glide });
      strength.value = withTiming(0, { duration: PassLight.leaves, easing: Ease.glide });
      Touch.arrives();
      passSound.gone();
    } catch (error) {
      logger.warn('[PassLight] share sheet failed', error);
      if (!isOpen.current) return;
      goBack();
      showDialog('That didn’t share', 'Try again.');
    }
  }, [bookId, chapter, from, goBack, height, light, picked, strength]);

  const opening = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (opening.current) clearTimeout(opening.current); }, []);
  const lift = useCallback(() => {
    if (lifted.current) return;
    lifted.current = true;
    setStage('lifted');
    light.value = withTiming(top, { duration: PassLight.goes, easing: Ease.glide });
    strength.value = withTiming(1, { duration: PassLight.goes, easing: Ease.glide });
    Touch.blooms();
    passSound.lift();
    opening.current = setTimeout(() => { void offer(); }, reducedMotion ? 0 : PassLight.goes);
  }, [light, offer, reducedMotion, strength, top]);

  const ready = whole && stage === 'held';
  const carrying = useMemo(() => {
    const pan = Gesture.Pan()
      .enabled(ready)
      .maxPointers(1)
      .minDistance(0)
      .onBegin(() => {
        took.value = light.value;
        notch.value = 0;
        strayed.value = false;
        strength.value = withTiming(1, { duration: PassLight.wakes, easing: Ease.out });
        runOnJS(Touch.press)();
      })
      .onUpdate(({ translationX, translationY }) => {
        if (Math.max(Math.abs(translationX), Math.abs(translationY)) >= PassLight.touch) strayed.value = true;
        light.value = Math.min(rest, Math.max(top, took.value + translationY));
        const reached = Math.floor(taken.value * NOTCHES);
        if (reached !== notch.value) {
          notch.value = reached;
          runOnJS(Touch.notch)(reached / NOTCHES);
        }
      })
      .onFinalize(({ state }, ended) => {
        // A finger that never moved ends as a pan that failed. Only the phone taking the touch away cancels it.
        const touched = state !== State.CANCELLED && !strayed.value;
        if (touched || (ended && taken.value > PassLight.enough)) {
          runOnJS(lift)();
          return;
        }
        light.value = withTiming(rest, { duration: PassLight.returns, easing: Ease.glide });
        strength.value = withTiming(PassLight.waits, { duration: PassLight.returns, easing: Ease.glide });
      });
    return pan;
  }, [lift, light, notch, ready, rest, strayed, strength, taken, took, top]);

  const nameIt = () => {
    Touch.select();
    mmkvStorage.setItem(UNNAMED_KEY, unnamed ? '0' : '1');
    setUnnamed(!unnamed);
  };
  const { text: ownText, translation } = params;
  const sendPicture = useCallback(() => {
    router.replace({ pathname: '/share-card', params: { text: ownText, reference, translation, type: 'verse' } });
  }, [ownText, reference, router, translation]);
  // A few verses are in one translation and not in another, and those go out as a picture.
  const missing = isError || (verses !== undefined && !whole);
  useEffect(() => {
    if (missing) sendPicture();
  }, [missing, sendPicture]);

  const quieter = useAnimatedStyle(() => ({ opacity: 1 - calmly(share(taken.value, 0, PassLight.hushed)) }));
  const wordsTop = Math.max(insets.top + Size.action + Spacing['6'], height * PassLight.words);
  // A closed iPhone Duo keeps a strip at its side for the clock. Everything stands in the middle of the rest.
  const beside = { left: insets.left, right: insets.right };
  const room = width - insets.left - insets.right;
  const wordsWidth = Math.min(Measure.page, room - Page.gutter * 2);
  const count = text.split(/\s+/).length;
  const firstSize = sizeFor(count);
  const fitsIn = `${whole} ${count} ${page} ${Math.round(rest)} ${footHeight > 0} ${tight}`;
  const [fit, setFit] = useState({ fitsIn, size: firstSize });
  const size = fit.fitsIn === fitsIn ? fit.size : firstSize;
  /** Goes on to the next size, or stops the lines around the verse from growing, when it doesn't fit. */
  const fits = (tall: number) => {
    if (!whole || !footHeight) return false;
    const isTooTall = wordsTop + tall > rest - PassLight.clear;
    if (!tight && (aboveFoot < lowest || (isTooTall && size === SMALLEST_SIZE))) {
      setTightPage(page);
      return false;
    }
    if (!isTooTall || !canShrink(size, count)) return true;
    setFit({ fitsIn, size: size + 1 });
    return false;
  };
  const sent = stage === 'sent' || stage === 'copied';

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]} testID="pass-light">
      <HeldLight width={width} height={height} x={insets.left + room / 2} y={light} strength={strength} still={reducedMotion} />

      {sent ? (
        <View style={[styles.sent, { paddingTop: height * PassLight.lifted, paddingBottom: insets.bottom + Spacing['4'], paddingLeft: insets.left + Page.gutter, paddingRight: insets.right + Page.gutter }]}>
          <View>
            <LightWords header delay={PassLight.follows} text={stage === 'copied' ? COPIED : SENT} style={styles.sentWords} />
            <Animated.View entering={reducedMotion ? undefined : Arrive.soft(PassLight.leaves)}>
              <Text style={[styles.note, { color: colors.textMuted }]}>{`It opens ${reference}.`}</Text>
            </Animated.View>
          </View>
          <Animated.View entering={reducedMotion ? undefined : Arrive.soft(PassLight.leaves)} style={styles.done}>
            <Button size="hero" fullWidth label="Done" onPress={() => dismissOr(router, '/(tabs)/(today)')} />
          </Animated.View>
        </View>
      ) : (
        <>
          {/* Every size is laid out anew, since a phone reports no layout that comes out as tall as the last. */}
          <WordsAtOneSize key={`${fitsIn} ${size}`} beside={beside} top={wordsTop} fits={fits}>
            <LiftedWords text={whole ? text : ''} size={size} taken={taken} light={light} top={wordsTop} width={wordsWidth} still={reducedMotion} />
            <Animated.View style={quieter}>
              <Text maxFontSizeMultiplier={tight ? TextCap.fixed : TextCap.app} style={[styles.reference, { color: colors.textMuted }]}>{whole ? `${reference} BSB` : ''}</Text>
            </Animated.View>
          </WordsAtOneSize>

          <GestureDetector gesture={carrying}>
            <View
              accessible
              accessibilityRole="button"
              accessibilityLabel={`Send ${reference} as a light`}
              accessibilityHint="Opens the share sheet with a link to this verse"
              accessibilityState={{ disabled: !ready }}
              onAccessibilityTap={() => { if (ready) lift(); }}
              style={[styles.reach, beside, { top: rest - PassLight.reach, height: PassLight.reach * 2 }]}
              testID="pass-light-hold"
            />
          </GestureDetector>

          <Animated.View
            pointerEvents={stage === 'held' ? 'box-none' : 'none'}
            entering={reducedMotion ? undefined : Arrive.soft(PassLight.comes / 2)}
            onLayout={({ nativeEvent: { layout } }) => setFootHeight(layout.height)}
            testID="pass-light-foot"
            style={[styles.foot, beside, { paddingBottom: insets.bottom + Spacing['2'] }]}
          >
            <Animated.View pointerEvents="box-none" style={quieter}>
              <Text pointerEvents="none" maxFontSizeMultiplier={tight ? TextCap.fixed : TextCap.control} style={[styles.hint, { color: colors.text }]}>Lift the light to send this verse</Text>
              <Text pointerEvents="none" maxFontSizeMultiplier={tight ? TextCap.fixed : TextCap.control} style={[styles.note, { color: colors.textMuted }]}>
                {from ? 'They see the verse and your first name.' : 'They see the verse, and not who sent it.'}
              </Text>
              <View style={styles.choices}>
                {name ? <Button variant="ghost" quiet size="md" haptic={false} label={unnamed ? `Sign it ${name}` : 'Leave my name out'} onPress={nameIt} /> : null}
                <Button variant="ghost" quiet size="md" label="Send a picture" onPress={sendPicture} />
              </View>
            </Animated.View>
          </Animated.View>
        </>
      )}

      {/* Above the light's reach, so it always closes the page. */}
      <CloseButton on="page" accessibilityLabel="Close sharing" onPress={() => dismissOr(router, '/(tabs)/(today)')} style={[styles.close, { top: insets.top + Spacing['2'], right: insets.right + Page.gutter - Spacing['2'] }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  words: { position: 'absolute', alignItems: 'center' },
  reference: { ...Typography.uiMd, textAlign: 'center', marginTop: Spacing['4'] },
  reach: { position: 'absolute' },
  foot: { position: 'absolute', bottom: 0, alignItems: 'center', paddingHorizontal: Page.gutter },
  hint: { ...Typography.bodyMd, textAlign: 'center' },
  note: { ...Typography.uiMd, textAlign: 'center', marginTop: Spacing['1'] },
  choices: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: Spacing['2'] },
  sent: { flex: 1, alignItems: 'center', justifyContent: 'space-between' },
  sentWords: { ...Typography.displayLg, textAlign: 'center' },
  done: { width: '100%', maxWidth: Measure.action },
  close: { position: 'absolute' },
});
