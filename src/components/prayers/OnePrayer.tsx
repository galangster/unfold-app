import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type GestureResponderEvent, type Text as NativeText } from 'react-native';
import Animated from 'react-native-reanimated';
import { CaretRightIcon } from '@/components/icons';
import { CrisisResourcesCard } from '@/components/journal/CrisisResourcesCard';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { PressFade } from '@/components/ui/PressFade';
import { BEAT_MS } from '@/constants/animations';
import { Lamps } from '@/constants/light';
import { IconSize, IconWeight, Measure, Page, Size, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useCrisisMentions } from '@/hooks/useCrisisMentions';
import { Arrive, Leave } from '@/lib/arrive';
import { namesCrisis } from '@/lib/crisis-words';
import { Touch } from '@/lib/haptics';
import { howAnswered, prayerDate, type Prayer } from '@/lib/prayers';
import { useTheme } from '@/lib/theme';
import { readerGoesTo } from './WallRows';

/** A quick stroke this far goes on to the next lamp (points, ms). */
const STROKE = { begins: 10, way: 50, lasts: 600 } as const;
/** Longer than this a prayer is set smaller. */
const LONG = 70;

/**
 * One prayer, and its lamp or window over it. The lamp is held while someone
 * prays, and a stroke to the side goes on to the next. Answering has a button
 * of its own, so it is never done by accident.
 */
export function OnePrayer({ prayer, dayTitle, now, sill, low, foot, after, answering, alone, onHold, onPrayed, onStroke, onAnswered, onNotAnswered, onHow, onDay }: {
  prayer: Prayer;
  /** The reading it was written with. */
  dayTitle?: string;
  now: Date;
  /** Where the lamp's sill stands (points from the top). The words begin under it. */
  sill: number;
  /** The page is a low one: smaller words, closer together. */
  low: boolean;
  foot: number;
  /** The words wait this long for the wall to go by (ms). From lamp to lamp, and after writing, nothing does. */
  after: number;
  /** The lamp is turning into its window. Everything else steps back. */
  answering: boolean;
  /** No other prayer waits. */
  alone: boolean;
  onHold: (on: boolean) => void;
  onPrayed: () => void;
  onStroke: (way: 1 | -1) => void;
  onAnswered: () => void;
  onNotAnswered: () => void;
  onHow: () => void;
  onDay: () => void;
}) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const crisis = useCrisisMentions(prayer.text);
  const [praying, setPraying] = useState(false);
  const [amen, setAmen] = useState(false);
  const held = useRef<{ at: number; x: number; y: number } | null>(null);
  const counted = useRef<ReturnType<typeof setTimeout> | null>(null);
  const said = useRef<ReturnType<typeof setTimeout> | null>(null);
  const waits = !prayer.isAnswered && !answering;
  const how = howAnswered(prayer);

  useEffect(() => () => {
    if (counted.current) clearTimeout(counted.current);
    if (said.current) clearTimeout(said.current);
  }, []);
  // The next lamp starts afresh, and a screen reader begins with its words.
  const heading = useRef<NativeText>(null);
  /** Coming from the wall, the words wait until it has gone by. */
  const waitsFor = reducedMotion ? 0 : after;
  useEffect(() => {
    setAmen(false);
    // VoiceOver passes over what can't be seen yet.
    const seen = setTimeout(() => readerGoesTo(heading.current), waitsFor + BEAT_MS);
    return () => clearTimeout(seen);
  }, [prayer.key, waitsFor]);

  const prayed = () => {
    onPrayed();
    setAmen(true);
    if (said.current) clearTimeout(said.current);
    said.current = setTimeout(() => setAmen(false), Lamps.amen);
  };
  const grab = ({ nativeEvent }: GestureResponderEvent) => {
    held.current = { at: Date.now(), x: nativeEvent.pageX, y: nativeEvent.pageY };
    if (!waits) return;
    counted.current = setTimeout(() => {
      setPraying(true);
      onHold(true);
      Touch.soft();
      counted.current = setTimeout(Touch.soft, Lamps.prays - Lamps.takes);
    }, Lamps.takes);
  };
  /** A finger that sets off to the side before that is on its way to the next one. */
  const moved = ({ nativeEvent }: GestureResponderEvent) => {
    if (!praying && held.current && Math.abs(nativeEvent.pageX - held.current.x) > STROKE.begins && counted.current) clearTimeout(counted.current);
  };
  const letGo = (event: GestureResponderEvent | null) => {
    const from = held.current;
    held.current = null;
    if (counted.current) clearTimeout(counted.current);
    if (praying) {
      setPraying(false);
      onHold(false);
    }
    if (!from || !event) return;
    const lasted = Date.now() - from.at;
    const [dx, dy] = [event.nativeEvent.pageX - from.x, event.nativeEvent.pageY - from.y];
    if (lasted < STROKE.lasts && Math.abs(dx) > STROKE.way && Math.abs(dx) > Math.abs(dy)) onStroke(dx < 0 ? 1 : -1);
    else if (praying && lasted >= Lamps.prays) prayed();
  };

  const written = prayerDate(prayer.createdAt, now);
  const answered = prayerDate(prayer.answeredAt, now);
  const when = prayer.isAnswered
    ? ['Answered', answered].filter(Boolean).join(' ')
    : [['Written', written].filter(Boolean).join(' '), dayTitle].filter(Boolean).join(' · ');
  const line = praying ? 'Let go when you’re done' : amen ? 'Amen' : 'Hold while you pray';

  return (
    <View style={StyleSheet.absoluteFill} testID="one-prayer">
      <View
        testID="prayer-lamp"
        accessible={waits}
        accessibilityRole="button"
        accessibilityLabel="Pray for this now"
        accessibilityActions={PRAY}
        onAccessibilityAction={prayed}
        onAccessibilityTap={prayed}
        onStartShouldSetResponder={() => !answering}
        onResponderTerminationRequest={() => false}
        onResponderGrant={grab}
        onResponderMove={moved}
        onResponderRelease={letGo}
        onResponderTerminate={() => letGo(null)}
        style={[styles.lamp, { height: sill + Spacing['8'] }]}
      />
      <View pointerEvents="box-none" style={[styles.under, { top: sill + Spacing[low ? '4' : '8'], paddingBottom: foot + Spacing['4'], gap: Spacing[low ? '2' : '4'] }]}>
        <Animated.View key={prayer.key} entering={reducedMotion ? undefined : Arrive.tell(waitsFor)} style={styles.told}>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.words} showsVerticalScrollIndicator={false} alwaysBounceVertical={false}>
            <Text ref={heading} accessibilityRole="header" style={[low || prayer.text.length > LONG ? styles.long : styles.text, { color: prayer.isAnswered ? colors.accent : colors.text }]}>{prayer.text.trim()}</Text>
            {how && !answering ? <Text style={[styles.how, { color: colors.text }]}>{how}</Text> : null}
            {answering ? null : (
              <PressFade accessibilityRole="link" accessibilityLabel={`${when}. Opens the day you wrote it`} onPress={onDay} style={styles.day}>
                <Text style={[styles.when, { color: colors.textMuted }]}>{when}</Text>
                <CaretRightIcon size={IconSize.xs} color={colors.textMuted} weight={IconWeight.base} />
              </PressFade>
            )}
            {namesCrisis(crisis) && !answering ? <CrisisResourcesCard crisis={crisis} /> : null}
          </ScrollView>
        </Animated.View>
        <Animated.View entering={reducedMotion ? undefined : Arrive.tell(waitsFor)} pointerEvents="box-none" style={[styles.foot, { gap: Spacing[low ? '2' : '4'] }]}>
          {waits ? (
            <Animated.View key={line} entering={reducedMotion ? undefined : Arrive.page()} exiting={reducedMotion ? undefined : Leave.quick()} pointerEvents="none">
              <Text style={[amen && !praying ? styles.amen : styles.hint, { color: amen && !praying ? colors.accent : colors.textMuted }]}>{line}</Text>
            </Animated.View>
          ) : null}
          {answering ? null : (
            <View pointerEvents={praying ? 'none' : 'auto'} style={styles.actions}>
              {prayer.isAnswered ? (
                <>
                  <Button variant="soft" size="lg" label={how ? 'Change the line' : 'Say how'} accessibilityLabel={how ? 'Change the line on how it was answered' : 'Say how it was answered'} onPress={onHow} />
                  <Button variant="ghost" quiet size="lg" label="Not answered after all" onPress={onNotAnswered} />
                </>
              ) : (
                <>
                  <Button variant="soft" size="lg" haptic={false} label="It was answered" onPress={onAnswered} />
                  {alone ? null : <Button variant="ghost" size="lg" haptic={false} label="Next prayer" onPress={() => onStroke(1)} />}
                </>
              )}
            </View>
          )}
        </Animated.View>
      </View>
    </View>
  );
}

const PRAY = [{ name: 'activate' as const, label: 'Pray for this now' }];

const styles = StyleSheet.create({
  lamp: { position: 'absolute', left: 0, right: 0, top: 0 },
  under: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingHorizontal: Page.gutter },
  told: { flex: 1, width: '100%', maxWidth: Measure.dialog },
  foot: { width: '100%', alignItems: 'center' },
  scroll: { flexGrow: 0 },
  words: { alignItems: 'center', gap: Spacing['3'], paddingTop: Spacing['2'] },
  text: { ...Type.block.title.hero, textAlign: 'center' },
  long: { ...Type.block.title.xl, textAlign: 'center' },
  how: { ...Type.read.text.base, textAlign: 'center' },
  day: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing['1'], minHeight: Size.touch, maxWidth: '100%' },
  when: { ...Type.block.text.footnote, flexShrink: 1, textAlign: 'center' },
  hint: { ...Type.block.text.subhead, textAlign: 'center' },
  amen: { ...Type.block.title.xl, textAlign: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: Spacing['3'], minHeight: Size.field },
});
