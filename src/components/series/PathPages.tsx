import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeOut, runOnJS, useAnimatedReaction, type SharedValue } from 'react-native-reanimated';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { LifeContextInput } from '@/components/LifeContextInput';
import { VoiceInputBar } from '@/components/VoiceInputBar';
import { CrisisHelp } from '@/components/journal/CrisisHelp';
import { Unveil } from '@/components/light/Unveil';
import { AppText as Text } from '@/components/ui/AppText';
import { Chip } from '@/components/ui/Chip';
import { SegmentTabs } from '@/components/ui/SegmentTabs';
import { WritingField } from '@/components/ui/WritingField';
import { Ease, Narrative, Duration, beat } from '@/constants/animations';
import { Measure, Page, Size, Spacing } from '@/constants/spacing';
import { TextCap, Type, Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive } from '@/lib/arrive';
import type { PathMoment, Spot } from '@/lib/path-land';
import type { SeriesLengthOption } from '@/lib/series-length-options';
import { smartQuotes } from '@/lib/smart-quotes';
import { INPUT_LIMITS, remainingCharsLabel } from '@/lib/validation';
import type { UserProfile } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { PathWords, type WayWord } from './PathWords';

export interface AskedBack { question: string; subtext: string; chips: string[] }

/** The land moves on first, and the next words come to it. */
const AFTER = Narrative.reveal;
const LEAVES = FadeOut.duration(Narrative.settle).easing(Ease.out);

/** One page of the path: everything on it comes up where it stands, and goes the same way. */
function Fades({ children }: { children: React.ReactNode }) {
  const { exiting } = useAccessibleAnimation();
  return <Animated.View exiting={exiting(LEAVES)} pointerEvents="box-none" style={styles.fill}>{children}</Animated.View>;
}

function Heading({ text }: { text: string }) {
  const { colors } = useTheme();
  return <Unveil stands after={AFTER} text={text} style={[Typography.onboardingHeadline, { color: colors.text }]} />;
}

function Note({ text, late = 2 }: { text: string; late?: number }) {
  const { colors } = useTheme();
  const { entering } = useAccessibleAnimation();
  return (
    <Animated.View key={text} entering={entering(Arrive.linger(AFTER + beat(late)))}>
      <Text style={[Type.read.text.subhead, { color: colors.textMuted }]}>{text}</Text>
    </Animated.View>
  );
}

export function WordPage({ heading, words, spots, chosen, onChoose, width, top }: {
  heading: string;
  words: readonly WayWord[];
  spots: readonly Spot[];
  chosen: string | null;
  onChoose: (index: number) => void;
  width: number;
  /** How far down the screen this page begins. The spots are measured from the top of the screen. */
  top: number;
}) {
  return (
    <Fades>
      <View pointerEvents="none" style={styles.words}>
        <Heading text={heading} />
        <Note text="Carry the light to a word." />
      </View>
      <View pointerEvents="box-none" style={[styles.over, { top: -top }]}>
        <PathWords key={words[0].id} name={heading} words={words} spots={spots} chosen={chosen} onChoose={onChoose} width={width} />
      </View>
    </Fades>
  );
}

export function TellPage({ heading, value, onChange, giving, foot, onArea }: {
  heading: string;
  value: string;
  onChange: (text: string) => void;
  /** Their words are on their way into the light. */
  giving: boolean;
  foot: number;
  /** Where the writing is on this page. */
  onArea: (area: { y: number; height: number }) => void;
}) {
  const { colors } = useTheme();
  const { entering, exiting } = useAccessibleAnimation();
  return (
    <Fades>
      <KeyboardAwareScrollView bottomOffset={foot} keyboardShouldPersistTaps="handled" alwaysBounceVertical={false} showsVerticalScrollIndicator={false} contentContainerStyle={[styles.writing, { paddingBottom: foot }]}>
        <View style={styles.head}>
          <Heading text={heading} />
          <Note text="In your own words. It shapes every day." />
        </View>
        {giving ? null : (
          <Animated.View
            entering={entering(Arrive.linger(AFTER + beat(4)))}
            exiting={exiting(FadeOut.duration(Narrative.sweep).easing(Ease.loop))}
            onLayout={({ nativeEvent: { layout } }) => onArea({ y: layout.y, height: layout.height - Size.touch - Spacing[3] })}
          >
            <LifeContextInput bare value={value} onChangeText={onChange} colors={colors} isDark />
          </Animated.View>
        )}
      </KeyboardAwareScrollView>
    </Fades>
  );
}

/** One question back, about what they wrote. */
export function AskPage({ asked, value, onChange, foot }: { asked: AskedBack; value: string; onChange: (text: string) => void; foot: number }) {
  const { colors } = useTheme();
  const { entering } = useAccessibleAnimation();
  const left = remainingCharsLabel(value.length, INPUT_LIMITS.LONG_TEXT.max);
  return (
    <Fades>
      <KeyboardAwareScrollView bottomOffset={foot} keyboardShouldPersistTaps="handled" alwaysBounceVertical={false} showsVerticalScrollIndicator={false} contentContainerStyle={[styles.writing, { paddingBottom: foot }]}>
        <View style={styles.head}>
          <Heading text={smartQuotes(asked.question)} />
          {asked.subtext ? <Note text={smartQuotes(asked.subtext)} /> : null}
        </View>
        <Animated.View entering={entering(Arrive.linger(AFTER + beat(4)))} style={styles.answers}>
          {asked.chips.length > 0 && (
            <View style={styles.chips}>
              {asked.chips.map((chip) => (
                <Chip key={chip} variant="answer" size="touch" label={chip} selected={value === chip} onPress={() => onChange(value === chip ? '' : chip)} />
              ))}
            </View>
          )}
          <WritingField value={value} onChangeText={onChange} placeholder="Or say it your own way" accessibilityLabel="Your answer" multiline scrollEnabled={false} maxLength={INPUT_LIMITS.LONG_TEXT.max} style={styles.field} />
          {left ? <Text accessibilityLiveRegion="polite" style={[Type.read.text.footnote, { color: colors.textMuted }]}>{left}</Text> : null}
          <VoiceInputBar named keepsHeard value={value} onChangeText={onChange} />
          {/* A suggestion they tapped is not in their own words. */}
          <CrisisHelp words={asked.chips.includes(value) ? '' : value} />
        </Animated.View>
      </KeyboardAwareScrollView>
    </Fades>
  );
}

const MINUTES: readonly { id: string; label: string; value: UserProfile['readingDuration'] }[] = [
  { id: '5', label: '5 min', value: 5 },
  { id: '15', label: '15 min', value: 15 },
  { id: '30', label: '30 min', value: 30 },
];

export function FarPage({ heading, options, spots, days, minutes, now, onChoose, width, top, sky }: {
  heading: string;
  options: readonly SeriesLengthOption[];
  spots: readonly Spot[];
  days: number;
  /** The land, whose light is at a day. */
  now: SharedValue<PathMoment>;
  onChoose: (days: number) => void;
  minutes: UserProfile['readingDuration'];
  width: number;
  top: number;
  /** How much of this page stands over the land. */
  sky: number;
}) {
  const { colors } = useTheme();
  const { entering } = useAccessibleAnimation();
  // The number is wherever the light is, so it counts as the light walks.
  const [at, setAt] = useState(1);
  useAnimatedReaction(() => Math.max(1, Math.round(now.value.at.day)), (day, before) => {
    if (day !== before) runOnJS(setAt)(day);
  });
  const chosen = options.find((option) => option.value === days);
  // Once the light is there it is said as it is offered: "4 weeks", not "28 days".
  const [count, unit] = at === days && chosen ? chosen.label.split(' ') : [String(at), at === 1 ? 'day' : 'days'];
  // The words keep to the sky. Where large text fills it, the line under the number goes first.
  const { fontScale } = useWindowDimensions();
  const [full, setFull] = useState<string | null>(null);
  const room = `${fontScale} ${width} ${sky}`;
  return (
    <Fades>
      <View pointerEvents="none" onLayout={({ nativeEvent }) => { if (nativeEvent.layout.height > sky) setFull(room); }} style={styles.words}>
        <Heading text={heading} />
        <Animated.View entering={entering(Arrive.linger(AFTER + beat(2)))} accessible accessibilityLabel={chosen?.accessibilityLabel} style={styles.count}>
          <Text maxFontSizeMultiplier={TextCap.display} style={[styles.number, { color: colors.text }]}>{count}</Text>
          <Text maxFontSizeMultiplier={TextCap.display} style={[Type.line.title['2xl'], { color: colors.text }]}>{unit}</Text>
        </Animated.View>
        {chosen && full !== room ? <Said key={`${chosen.value} ${minutes}`} text={`${chosen.description.replace(/\.$/, '')}, ${minutes} minutes a day`} /> : null}
      </View>
      <View pointerEvents="box-none" style={[styles.over, { top: -top }]}>
        <PathWords
          even
          name="How many days"
          words={options.map((option) => ({ id: String(option.value), word: option.label.startsWith(`${option.value} `) ? String(option.value) : option.label, label: option.accessibilityLabel }))}
          spots={spots}
          chosen={String(days)}
          onChoose={(index) => onChoose(options[index].value)}
          width={width}
        />
      </View>
    </Fades>
  );
}

/** One line in the place of another: the new one comes up as the old one goes. */
function Said({ text }: { text: string }) {
  const { colors } = useTheme();
  const { entering, exiting } = useAccessibleAnimation();
  return (
    <Animated.View entering={entering(Arrive.tell(Duration.normal))} exiting={exiting(FadeOut.duration(Duration.normal).easing(Ease.out))}>
      <Text style={[Type.read.text.subhead, { color: colors.textMuted }]}>{text}</Text>
    </Animated.View>
  );
}

/** How long a day takes. It stands with the buttons, at the foot of the page. */
export function Minutes({ minutes, onChange }: { minutes: UserProfile['readingDuration']; onChange: (minutes: UserProfile['readingDuration']) => void }) {
  const { entering, exiting } = useAccessibleAnimation();
  return (
    <Animated.View entering={entering(Arrive.linger(AFTER + beat(3)))} exiting={exiting(LEAVES)} style={styles.minutes}>
      <SegmentTabs tabs={MINUTES} value={String(minutes)} onChange={(id) => onChange(MINUTES.find((tab) => tab.id === id)!.value)} inset={false} longest={6} name="Minutes a day" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: Size.action, left: 0, right: 0, bottom: 0 },
  words: { width: '100%', maxWidth: Measure.page, alignSelf: 'center', paddingHorizontal: Page.gutter, gap: Spacing[2] },
  over: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  writing: { flexGrow: 1, width: '100%', maxWidth: Measure.page, alignSelf: 'center', paddingHorizontal: Page.gutter },
  head: { gap: Spacing[2], paddingBottom: Spacing[6] },
  answers: { gap: Spacing[5] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[2] },
  field: { minHeight: Size.rowLarge, ...Type.read.title['2xl'] },
  count: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing[3] },
  number: { ...Type.block.title['7xl'] },
  minutes: { marginBottom: Spacing[3] },
});
