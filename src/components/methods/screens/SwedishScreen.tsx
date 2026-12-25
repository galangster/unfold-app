import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { ArrowRightIcon, LightbulbIcon, QuestionIcon } from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { PressScale } from '@/components/ui/PressScale';
import { alpha } from '@/components/ui/utils';
import { LightMove } from '@/constants/light';
import { Corner } from '@/constants/radius';
import { Gap, IconSize, IconWeight, Measure, Size, Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { TextCap, Type } from '@/constants/typography';
import { Touch } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';
import { citedIn } from '../kit/cited';
import { from, own, presetFor, quote } from '../kit/fit';
import { MethodFrame } from '../kit/MethodFrame';
import { Stack, useFitted } from '../kit/Stack';
import { useRoom } from '../kit/useRoom';
import type { ShapedScreenProps } from '../ShapedScreen';

const MARKS = [
  { Icon: LightbulbIcon, name: 'Shines', cue: 'Tap the line that shines.' },
  { Icon: QuestionIcon, name: 'Puzzles me', cue: 'Tap the line that puzzles you.' },
  { Icon: ArrowRightIcon, name: 'Do this', cue: 'Tap the line that tells you what to do.' },
] as const;
const TRAY = Spacing['20'];
const NOTE = Spacing['24'];
/** The margin the marks are written in. */
const MARGIN = Spacing['12'];

/**
 * The Swedish method. Read with three marks in hand: a light for what shines,
 * a question mark for what puzzles, an arrow for what to do. Pick one up, tap
 * the line it belongs to, and it goes into the margin.
 */
export function SwedishScreen({ experience, reference, ...screen }: ShapedScreenProps<'swedish_method'>) {
  const { still } = screen;
  const { colors } = useTheme();
  const room = useRoom({ stacked: true });
  const [inHand, setInHand] = useState(0);
  const [put, setPut] = useState<(number | null)[]>([null, null, null]);
  /** The mark whose question is being read. */
  const [asked, setAsked] = useState<number | null>(null);
  const done = put.every((line) => line !== null);

  const width = Math.min(room.all.width, Measure.page);
  const left = (room.width - width) / 2;
  const list = { x: left, y: room.all.y, width, height: room.all.height - NOTE };
  const height = list.height / experience.lines.length;
  const box = { width: width - MARGIN - Spacing['3'], height: height - Spacing['4'] };
  const sizes = useFitted(useMemo(() => experience.lines.map((line) => [quote(line.text)]), [experience.lines]), box);
  const face = presetFor('quote', Math.max(2, sizes.quote), sizes.own);
  const thoughts = [experience.shines, experience.puzzles, experience.act];

  const place = (line: number) => {
    const next = put.map((held, mark) => (mark === inHand ? line : held));
    setPut(next);
    setAsked(inHand);
    const free = next.findIndex((held) => held === null);
    if (free >= 0) setInHand(free);
    if (free < 0) Touch.arrives(); else Touch.kept();
  };
  const pick = (mark: number) => {
    Touch.select();
    setInHand(mark);
    if (put[mark] !== null) setAsked(mark);
  };
  const again = () => {
    setPut([null, null, null]);
    setAsked(null);
    setInHand(0);
  };
  const cited = citedIn(reference, experience.translation).verse(...experience.lines.map((line) => line.verse));

  return (
    <MethodFrame screen={screen} cue={done ? 'Now you have something to talk about.' : MARKS[inHand].cue} done={done} onAgain={again} testID="swedish-screen">
      {experience.lines.map((line, index) => {
        const here = MARKS.map((_, mark) => mark).filter((mark) => put[mark] === index);
        return (
          <PressFade
            key={index}
            accessibilityRole="button"
            accessibilityLabel={line.text}
            accessibilityHint={done ? undefined : `Marks it: ${MARKS[inHand].name}`}
            accessibilityValue={here.length > 0 ? { text: here.map((mark) => MARKS[mark].name).join(', ') } : undefined}
            onPress={() => (done && here.length > 0 ? pick(here[here.length - 1]) : place(index))}
            style={[styles.line, { left: list.x, top: list.y + height * index, width, height, borderBottomColor: colors.border, borderBottomWidth: index < experience.lines.length - 1 ? Stroke.hair : 0 }]}
            testID={`swedish-line-${index}`}
          >
            {here.length > 0 ? <Lit still={still} /> : null}
            <Text maxFontSizeMultiplier={TextCap.display} style={[face, { color: colors.text }]}>{line.text}</Text>
          </PressFade>
        );
      })}
      {MARKS.map(({ Icon }, mark) => {
        const line = put[mark];
        if (line === null) return null;
        const beside = put.filter((held, other) => held === line && other < mark).length;
        const many = put.filter((held) => held === line).length;
        const slot = left + (width / 3) * (mark + 0.5) - Size.small / 2;
        return (
          <Flying
            key={`${mark}-${line}`}
            fromX={slot}
            fromY={room.foot.y}
            x={left + (MARGIN - Size.small) / 2}
            y={list.y + height * (line + 0.5) - Size.small / 2 + (beside - (many - 1) / 2) * Size.small * 0.8}
            still={still}
          >
            <Icon size={IconSize['2xl']} color={colors.accent} weight={IconWeight.firm} />
          </Flying>
        );
      })}
      <Stack lines={asked === null ? [from(cited)] : [own(thoughts[asked])]} all={thoughts.map((text) => [own(text)])} name={asked ?? 'where'} rect={{ x: left, y: list.y + list.height + Spacing['2'], width, height: NOTE - Spacing['5'] }} still={still} />
      {done ? null : (
        <View style={[styles.tray, { left, width, top: room.height - room.bottom - TRAY }]}>
          {MARKS.map(({ Icon, name }, mark) => (
            <PressScale
              key={name}
              accessibilityRole="button"
              accessibilityState={{ selected: inHand === mark }}
              accessibilityLabel={name}
              accessibilityHint="Then tap the line it belongs to"
              onPress={() => pick(mark)}
              style={[styles.mark, { borderColor: inHand === mark ? colors.accent : colors.border, backgroundColor: inHand === mark ? alpha(colors.accent, Tint.fill) : 'transparent' }]}
              testID={`swedish-mark-${mark}`}
            >
              <Icon size={IconSize['2xl']} color={put[mark] === null ? colors.accent : colors.textMuted} weight={IconWeight.firm} />
              <Text maxFontSizeMultiplier={TextCap.label} style={[Type.line.text.sm, { color: colors.text }]}>{name}</Text>
            </PressScale>
          ))}
        </View>
      )}
    </MethodFrame>
  );
}

/** The wash of light behind a line that has a mark. */
function Lit({ still }: { still: boolean }) {
  const { colors } = useTheme();
  const on = useSharedValue(still ? 1 : 0);
  useEffect(() => { on.value = still ? 1 : withTiming(1, LightMove.kindle); }, [on, still]);
  const lit = useAnimatedStyle(() => ({ opacity: on.value }));
  return <Animated.View style={[StyleSheet.absoluteFill, styles.lit, { backgroundColor: alpha(colors.accent, Tint.soft) }, lit]} />;
}

/** A mark on its way from the tray to its line, in one low arc. */
function Flying({ fromX, fromY, x, y, still, children }: { fromX: number; fromY: number; x: number; y: number; still: boolean; children: ReactNode }) {
  const gone = useSharedValue(still ? 1 : 0);
  useEffect(() => { gone.value = still ? 1 : withTiming(1, LightMove.travel); }, [gone, still]);
  const flight = useAnimatedStyle(() => {
    const k = gone.value;
    return { transform: [{ translateX: fromX + (x - fromX) * k }, { translateY: fromY + (y - fromY) * k - Math.sin(k * Math.PI) * Spacing['11'] }, { scale: 1 + 0.25 * Math.sin(k * Math.PI) }] };
  }, [fromX, fromY, x, y]);
  return <Animated.View pointerEvents="none" style={[styles.flying, flight]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  line: { position: 'absolute', justifyContent: 'center', paddingLeft: MARGIN, paddingRight: Spacing['3'] },
  lit: { borderRadius: Corner.row, marginVertical: Spacing['1'] },
  flying: { position: 'absolute', left: 0, top: 0, width: Size.small, height: Size.small, alignItems: 'center', justifyContent: 'center' },
  tray: { position: 'absolute', height: TRAY, flexDirection: 'row', gap: Gap.inside },
  mark: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing['2'], borderWidth: Stroke.strong, borderRadius: Corner.cardPanel },
});
