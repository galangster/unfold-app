import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { ReaderText } from '@/components/reading/ReaderText';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { PressFade } from '@/components/ui/PressFade';
import { WritingField } from '@/components/ui/WritingField';
import { alpha } from '@/components/ui/utils';
import { LightMove } from '@/constants/light';
import { Corner } from '@/constants/radius';
import { Gap, Measure, Page, Size, Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { TextCap, Type } from '@/constants/typography';
import { Arrive } from '@/lib/arrive';
import { Touch } from '@/lib/haptics';
import type { SoapResponses } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { useReadingFont } from '@/lib/useReadingFont';
import { MethodFrame } from '../kit/MethodFrame';
import { useKeyboardHeight } from '../kit/useKeyboardHeight';
import { useRoom } from '../kit/useRoom';
import { SOAP_PARTS } from '../method-words';
import type { ShapedScreenProps } from '../ShapedScreen';

/** A pause this long in the writing, and it is kept (ms). */
const KEEP_AFTER = 800;
const SHUT = Size.action;
/** A part's name once the page is whole. */
const TOLD = Spacing['8'];
/** The big letter's column. */
const LETTER = { wide: Spacing['24'], size: Type.block.title['8xl'] };
/** How large the letter is beside a part that is shut, of its full size. */
const SMALL = 0.34;
/** A shut part's letter stands level with its name. */
const LOWER = (SHUT - LETTER.size.lineHeight * SMALL) / 2;
const FIELDS = ['scripture', 'observation', 'application', 'prayer'] as const satisfies readonly (keyof SoapResponses)[];

/**
 * SOAP. Four letters down one page, and one at a time opens to be filled in:
 * the line that stands out, what is seen in it, what it changes, a prayer. At
 * the end they stand together as one page, kept in the day's journal.
 */
export function SoapScreen({ experience, onKeep, draft, reference: _reference, verses: _verses, ...screen }: ShapedScreenProps<'soap_journal'>) {
  const { still } = screen;
  const { colors } = useTheme();
  const readingFont = useReadingFont();
  const room = useRoom({ stacked: true });
  const keyboard = useKeyboardHeight();
  const [open, setOpen] = useState(0);
  const [words, setWords] = useState<readonly string[]>(() => draft?.current ?? SOAP_PARTS.map(() => ''));
  const [done, setDone] = useState(false);

  // While the keyboard is up the shut parts step aside, so the open one keeps its room.
  const writing = keyboard > 0 && !done;
  const free = room.all.height + (writing ? room.foot.height + room.bottom - keyboard : done ? 0 : room.foot.height);
  const shut = writing ? 0 : SHUT;
  const heights = SOAP_PARTS.map((_, index) => (done ? free / SOAP_PARTS.length : index === open ? free - shut * (SOAP_PARTS.length - 1) : shut));
  const asks = [null, experience.see, experience.change, experience.pray];

  // What is written is kept as it is written, however the page is left. A line picked
  // and nothing more is not writing yet, so that waits for Finish.
  const written = words.slice(1).some((held) => held.trim());
  const latest = useRef<() => void>(() => undefined);
  latest.current = () => {
    const [scripture, observation, application, prayer] = words;
    onKeep?.({ scripture, observation, application, prayer });
  };
  const began = useRef(words);
  /** Something of this visit is in the journal or on its way there, so later changes go there too, also an empty line. */
  const keeps = useRef(written);
  useEffect(() => {
    if (draft) draft.current = words;
    if (words === began.current || !(written || keeps.current || done)) return;
    keeps.current = true;
    const wait = setTimeout(() => { latest.current(); }, KEEP_AFTER);
    return () => clearTimeout(wait);
  }, [done, draft, words, written]);
  useEffect(() => () => { if (keeps.current) latest.current(); }, []);

  const say = (index: number, text: string) => setWords((all) => all.map((held, i) => (i === index ? text : held)));
  const go = (index: number) => {
    Touch.tap();
    setDone(false);
    setOpen(index);
  };
  const kept = Boolean(onKeep) && words.some((held) => held.trim());
  const next = () => {
    if (open < SOAP_PARTS.length - 1) {
      go(open + 1);
      return;
    }
    Touch.kept();
    setDone(true);
    if (kept) latest.current();
  };

  return (
    <MethodFrame screen={screen} cue={done ? (kept ? 'Kept in your journal, as one page.' : 'That is your page for today.') : 'Four letters. One small thing in each.'} done={done} onAgain={() => { setDone(false); setOpen(0); }} testID="soap-screen">
      <View style={[styles.page, { top: room.all.y, width: Math.min(room.width, Measure.page) }]}>
        {SOAP_PARTS.map((part, index) => (
          <Part
            key={part.letter}
            letter={part.letter}
            name={part.name}
            height={heights[index]}
            open={!done && index === open}
            done={done}
            still={still}
            summary={words[index]}
            onOpen={() => go(index)}
          >
            {index === 0 ? (
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.lines}>
                <Text style={[Type.block.text.base, { color: colors.textMuted }]}>{part.ask}</Text>
                {experience.lines.map((line, at) => {
                  const chosen = words[0] === line.text;
                  return (
                    <PressFade
                      key={at}
                      accessibilityRole="button"
                      accessibilityState={{ selected: chosen }}
                      onPress={() => { say(0, line.text); if (index === open) go(1); }}
                      style={[styles.line, { backgroundColor: alpha(colors.accent, chosen ? Tint.wash : Tint.whisper), borderColor: chosen ? colors.accent : 'transparent' }]}
                      testID="soap-line"
                    >
                      <ReaderText style={[Type.block.title.xl, { color: colors.text }]}>{line.text}</ReaderText>
                    </PressFade>
                  );
                })}
              </ScrollView>
            ) : (
              <View style={styles.write}>
                <Text maxFontSizeMultiplier={TextCap.body} style={[Type.block.text.base, { color: colors.textMuted }]}>{asks[index]}</Text>
                <WritingField
                  multiline
                  value={words[index]}
                  onChangeText={(text) => say(index, text)}
                  placeholder="Write here"
                  accessibilityLabel={`${part.name}. ${asks[index]}`}
                  style={[styles.field, { fontFamily: readingFont.body }]}
                  testID={`soap-${FIELDS[index]}`}
                />
                <Button size="md" label={index === SOAP_PARTS.length - 1 ? 'Finish' : 'Next'} haptic={false} onPress={next} style={styles.next} testID="soap-next" />
              </View>
            )}
          </Part>
        ))}
      </View>
    </MethodFrame>
  );
}

/** One letter and what belongs to it. */
function Part({ letter, name, height, open, done, still, summary, onOpen, children }: {
  letter: string;
  name: string;
  height: number;
  open: boolean;
  done: boolean;
  still: boolean;
  summary: string;
  onOpen: () => void;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const readingFont = useReadingFont();
  const tall = useSharedValue(height);
  const big = open || done ? 1 : SMALL;
  const size = useSharedValue(big);
  useEffect(() => {
    tall.value = still ? height : withTiming(height, LightMove.gather);
    size.value = still ? big : withTiming(done ? 0.62 : big, LightMove.gather);
  }, [big, done, height, size, still, tall]);
  const row = useAnimatedStyle(() => ({ height: tall.value }));
  const grown = useAnimatedStyle(() => ({ opacity: 0.45 + 0.55 * Math.min(1, size.value), transform: [{ translateY: ((1 - Math.min(1, size.value)) / (1 - SMALL)) * LOWER }, { scale: size.value }] }));
  return (
    <Animated.View style={[styles.part, { borderTopColor: colors.border }, row]}>
      <Animated.View pointerEvents="none" style={[styles.letter, grown]}>
        <Text maxFontSizeMultiplier={TextCap.fixed} accessible={false} style={[LETTER.size, styles.big, { color: colors.accent }]}>{letter}</Text>
      </Animated.View>
      <View style={styles.rest}>
        <PressFade accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ expanded: open }} accessibilityValue={summary && !open ? { text: summary } : undefined} onPress={onOpen} disabled={open} style={[styles.name, done && styles.told]} testID={`soap-part-${letter}`}>
          <Text maxFontSizeMultiplier={TextCap.label} style={[Type.line.strong.base, { color: colors.text }]}>{name}</Text>
          {!open && !done && summary.trim() ? <Text numberOfLines={1} maxFontSizeMultiplier={TextCap.label} style={[Type.line.text.sm, styles.short, { color: colors.textMuted }]}>{summary}</Text> : null}
        </PressFade>
        {open ? <Animated.View entering={still ? undefined : Arrive.page()} style={styles.inside}>{children}</Animated.View> : null}
        {done ? (
          <Animated.View entering={still ? undefined : Arrive.tell()} style={styles.inside}>
            <Text maxFontSizeMultiplier={TextCap.body} numberOfLines={Math.min(3, Math.max(1, Math.floor((height - TOLD) / Type.read.text.base.lineHeight)))} style={[Type.read.text.base, { fontFamily: readingFont.body, color: summary.trim() ? colors.text : colors.textMuted }]}>{summary.trim() || 'Left open'}</Text>
          </Animated.View>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  page: { position: 'absolute', alignSelf: 'center' },
  part: { flexDirection: 'row', overflow: 'hidden', borderTopWidth: Stroke.hair },
  letter: { width: LETTER.wide, height: LETTER.size.lineHeight, alignItems: 'center', transformOrigin: 'top center' },
  big: { textAlign: 'center' },
  rest: { flex: 1, paddingRight: Page.gutter },
  name: { height: SHUT, flexDirection: 'row', alignItems: 'center', gap: Gap.inside },
  told: { height: TOLD },
  short: { flex: 1 },
  inside: { flex: 1, minHeight: 0 },
  lines: { gap: Spacing['2'], paddingBottom: Spacing['4'] },
  line: { minHeight: Size.touch, justifyContent: 'center', paddingVertical: Spacing['2'], paddingHorizontal: Spacing['3'], borderRadius: Corner.row, borderWidth: Stroke.line },
  write: { flex: 1, gap: Spacing['2'], paddingBottom: Spacing['3'] },
  field: { ...Type.read.text.lg, flex: 1, minHeight: Size.touch },
  next: { alignSelf: 'flex-start' },
});
