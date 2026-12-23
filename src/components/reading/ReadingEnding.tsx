/**
 * The end of a reading: one thing for this reader (lib/reading-ending), then
 * the day's prayer. Everything else waits in MoreFromThisDaySheet.
 */
import { useState, type ReactNode, type Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { CrisisResourcesCard } from '@/components/journal/CrisisResourcesCard';
import { Button } from '@/components/ui/Button';
import { ACCENT_THEMES } from '@/constants/colors';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useReadingFont } from '@/lib/useReadingFont';
import { FONT_SIZE_VALUES, type FontSize as ReaderFontSize } from '@/lib/reading-size';
import { useTheme } from '@/lib/theme';
import { ReaderText as Text } from './ReaderText';

/** A longer prayer is set for reading, not display. */
const DISPLAY_PRAYER_MAX = 120;
/** The reader's own words above the prayer, cut to a line or three. */
const OWN_WORDS_MAX = 140;
/** Where in the page the light starts to come up, and where it is full. */
const LIGHT_FROM = 0.7;
const LIGHT_SIZE = 320;

function displaySize(fontSize: ReaderFontSize) {
  const size = Math.round(FONT_SIZE_VALUES[fontSize].heading * 1.25);
  return { fontFamily: FontFamily.display, fontSize: size, lineHeight: Math.round(size * 1.15) };
}

/** The quiet label over the one thing. */
export function OneThingLabel() {
  const { colors } = useTheme();
  return <Text style={[styles.label, { color: colors.textMuted }]}>One thing for today</Text>;
}

/** The day's act, set as the one thing. */
export function OneThingAct({ act, comesBack, fontSize, children }: {
  act: string;
  /** When it returns as a reminder. Left out when it will not. */
  comesBack?: string | null;
  fontSize: ReaderFontSize;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View>
      <OneThingLabel />
      <Text accessibilityRole="header" style={[displaySize(fontSize), { color: colors.text }]}>{act}</Text>
      {comesBack ? <Text style={[styles.note, { color: colors.textMuted }]}>{comesBack}</Text> : null}
      {children}
    </View>
  );
}

/** A hard day: nothing asked, and help one tap away. */
export function RestToday({ fontSize }: { fontSize: ReaderFontSize }) {
  const { colors } = useTheme();
  const readingFont = useReadingFont();
  const [showHelp, setShowHelp] = useState(false);
  const { body } = FONT_SIZE_VALUES[fontSize];
  return (
    <View testID="reading-rest-section" style={styles.section}>
      <Text accessibilityRole="header" style={[displaySize(fontSize), { color: colors.text }]}>
        Nothing to do today.
      </Text>
      <Text style={[styles.restLine, { fontFamily: readingFont.body, fontSize: body, lineHeight: body * 1.6, color: colors.textMuted }]}>
        Your last check-in was a hard one. Let this be enough.
      </Text>
      {showHelp ? (
        <CrisisResourcesCard crisis={{ selfHarm: true, abuse: false, assault: false }} />
      ) : (
        <Button
          variant="ghost"
          quiet
          label="I need help right now"
          accessibilityHint="Shows crisis lines you can call or text"
          onPress={() => setShowHelp(true)}
          style={styles.edge}
        />
      )}
    </View>
  );
}

/** A soft sun behind the prayer that comes up as the reading ends. */
function EndingLight({ progress }: { progress?: SharedValue<number> }) {
  const { colors, isDark } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  // The light accents are dark enough to read as words, so on a light page they
  // would fall behind the prayer as a shadow. The dark theme's accent is a light.
  const glow = isDark ? colors.accent : ACCENT_THEMES.find((theme) => theme.light === colors.accent)?.dark ?? colors.accent;
  const style = useAnimatedStyle(() => {
    const at = reducedMotion || !progress ? 1 : progress.value;
    return {
      opacity: interpolate(at, [LIGHT_FROM, 1], [0, 1], Extrapolation.CLAMP),
      transform: [{ translateY: interpolate(at, [LIGHT_FROM, 1], [Spacing['16'], 0], Extrapolation.CLAMP) }],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.light, style]}
    >
      <Svg width={LIGHT_SIZE} height={LIGHT_SIZE}>
        <Defs>
          <RadialGradient id="reading-ending-light" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={glow} stopOpacity={isDark ? 0.3 : 0.55} />
            <Stop offset="0.45" stopColor={glow} stopOpacity={isDark ? 0.1 : 0.2} />
            <Stop offset="1" stopColor={glow} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={LIGHT_SIZE / 2} cy={LIGHT_SIZE / 2} r={LIGHT_SIZE / 2} fill="url(#reading-ending-light)" />
      </Svg>
    </Animated.View>
  );
}

/** The prayer that ends the reading. Amen, under it, finishes the day. */
export function EndingPrayer({ prayer, ownWords, fontSize, progress, headingRef }: {
  prayer: string;
  /** What the reader just wrote, so they pray with it in view. */
  ownWords?: string;
  fontSize: ReaderFontSize;
  progress?: SharedValue<number>;
  headingRef?: Ref<View>;
}) {
  const { colors } = useTheme();
  const readingFont = useReadingFont();
  const { body } = FONT_SIZE_VALUES[fontSize];
  const own = ownWords?.replace(/\s+/g, ' ').trim() ?? '';
  const ownShown = own.length > OWN_WORDS_MAX ? `${own.slice(0, OWN_WORDS_MAX).trimEnd()}…` : own;
  return (
    <View style={styles.prayer}>
      <EndingLight progress={progress} />
      {/* The page shows no heading here, so a screen reader is told what this is. */}
      <View ref={headingRef} accessible accessibilityRole="header" accessibilityLabel="A prayer" collapsable={false} style={styles.heading} />
      {ownShown ? (
        <Text
          testID="reading-own-words"
          accessibilityLabel={`You wrote: ${ownShown}`}
          style={[styles.own, { fontFamily: readingFont.body, fontSize: body, lineHeight: body * 1.5, color: colors.textMuted }]}
        >
          {`“${ownShown}”`}
        </Text>
      ) : null}
      <Text
        testID="reading-ending-prayer"
        style={[
          prayer.length <= DISPLAY_PRAYER_MAX
            ? displaySize(fontSize)
            : { fontFamily: readingFont.body, fontSize: body * 1.1, lineHeight: body * 1.8 },
          styles.centered,
          { color: colors.text },
        ]}
      >
        {prayer}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: Spacing['16'] },
  label: { ...Typography.uiMd, marginBottom: Spacing['3'] },
  note: { fontFamily: FontFamily.ui, fontSize: FontSize.sm, lineHeight: Leading[20], marginTop: Spacing['4'] },
  restLine: { marginTop: Spacing['3'] },
  edge: { alignSelf: 'flex-start', marginTop: Spacing['4'], marginLeft: -Spacing['4'] },
  prayer: { paddingTop: Spacing['20'], paddingHorizontal: Spacing['6'], alignItems: 'center' },
  light: { position: 'absolute', top: -Spacing['16'], alignSelf: 'center', width: LIGHT_SIZE, height: LIGHT_SIZE },
  heading: { alignSelf: 'stretch', height: 1 },
  own: { textAlign: 'center', marginBottom: Spacing['6'] },
  centered: { textAlign: 'center' },
});
