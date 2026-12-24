import { useEffect, useRef } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { LightPool } from '@/components/light/LightPool';
import { useLight } from '@/components/light/useLight';
import { ReaderText as Text } from '@/components/reading/ReaderText';
import { alpha } from '@/components/ui/utils/alpha';
import { Move } from '@/constants/animations';
import { Glowing } from '@/constants/light';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { useReaderScripture } from '@/hooks/useReaderScripture';
import { labelReference } from '@/lib/bible-translations';
import { stripOuterQuotes } from '@/lib/cn';
import { FONT_SIZE_VALUES, useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { useReadingFont } from '@/lib/useReadingFont';

/** A window onto the page. It keeps its height, so the controls under it stay still as the words grow. */
const WINDOW_HEIGHT = 184;
const FADE_HEIGHT = Spacing['16'];
const POOL = 560;
/** The reader's own leading for a passage. */
const PASSAGE_LEADING = 1.75;

/** Fills the window at every size. A shorter passage would leave part of the page empty. */
const ENOUGH_WORDS = 150;
const SHEPHERD = {
  reference: 'Psalm 23:1-3',
  translation: 'BSB',
  text: 'The LORD is my shepherd; I shall not want. He makes me lie down in green pastures; He leads me beside quiet waters. He restores my soul; He guides me in the paths of righteousness for the sake of His name.',
};

/** The top of the page the reader is on, in the look they are choosing. */
export function PagePreview() {
  const { colors, isDark } = useTheme();
  const { light, mode } = useLight();
  const readingFont = useReadingFont();
  const size = FONT_SIZE_VALUES[useUnfoldStore((s) => s.user?.fontSize ?? 'medium')].scripture;
  const today = useUnfoldStore((s) => {
    const series = s.devotionals.find((devotional) => devotional.id === s.currentDevotionalId);
    return series?.days?.find((day) => day.dayNumber === series.currentDay);
  });
  const own = today?.scriptureReference && (today.scriptureText?.length ?? 0) >= ENOUGH_WORDS;
  const reference = own ? today.scriptureReference : SHEPHERD.reference;
  const { text: passage = '', translation } = useReaderScripture(reference, own ? today.scriptureText : SHEPHERD.text);
  const label = labelReference(reference, translation ?? (own ? undefined : SHEPHERD.translation));
  const words = useWordsSettling(size);

  return (
    <View testID="page-preview" accessible accessibilityLabel={`Preview of your page, ${label}`} style={[styles.window, { backgroundColor: colors.background }]}>
      <View pointerEvents="none" style={styles.light}>
        <LightPool width={POOL} height={WINDOW_HEIGHT * 2} color={light} strength={Glowing.behindWords[mode]} />
      </View>
      <Text style={[styles.reference, { color: colors.accent }]}>{label}</Text>
      <Animated.View style={[styles.words, words]}>
        <Text
          style={{
            fontFamily: readingFont.body,
            fontSize: size,
            lineHeight: size * PASSAGE_LEADING,
            color: isDark ? colors.text : colors.textMuted,
          }}
        >
          {`“${stripOuterQuotes(passage)}”`}
        </Text>
      </Animated.View>
      <LinearGradient
        pointerEvents="none"
        colors={[alpha(colors.background, 0), colors.background]}
        locations={[0, 0.7]}
        style={styles.fade}
      />
    </View>
  );
}

/** The words set at their new size at once, and ease there from the size they had. */
function useWordsSettling(size: number) {
  const reducedMotion = useReducedMotion();
  const before = useRef(size);
  const scale = useSharedValue(1);

  useEffect(() => {
    if (before.current === size) return;
    const from = before.current / size;
    before.current = size;
    if (reducedMotion) return;
    scale.value = from;
    scale.value = withTiming(1, Move.settle);
  }, [reducedMotion, scale, size]);

  return useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
}

const styles = StyleSheet.create({
  window: { height: WINDOW_HEIGHT, overflow: 'hidden', paddingHorizontal: Spacing['4'], paddingTop: Spacing['5'] },
  light: { position: 'absolute', top: -WINDOW_HEIGHT, left: '50%', marginLeft: -POOL / 2 },
  reference: { ...Typography.cardMeta, marginBottom: Spacing['2'] },
  words: { transformOrigin: 'top left' },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: FADE_HEIGHT },
});
