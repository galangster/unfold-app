import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { useFlow } from '@/components/light/useFlow';
import { AppText as Text } from '@/components/ui/AppText';
import { Measure, Spacing } from '@/constants/spacing';
import { TextCap } from '@/constants/typography';
import { useTheme } from '@/lib/theme';
import { citedIn } from '../kit/cited';
import { from, own, presetFor, quote } from '../kit/fit';
import { usePen } from '../kit/Drawing';
import { MethodFrame, StepSurface } from '../kit/MethodFrame';
import { ROLL, Rolls } from '../kit/Rolls';
import { StackPages, useFitted } from '../kit/Stack';
import { centered, useRoom } from '../kit/useRoom';
import { useSteps } from '../kit/useSteps';
import type { ShapedScreenProps } from '../ShapedScreen';

const REACH = 104;

/**
 * Expository study. A scroll with the passage on it, a line at a time in its
 * own order. The line in the middle is the one being read, and what it means is
 * under the scroll. Pulling rolls it on.
 */
export function ExpositoryScreen({ experience, reference, ...screen }: ShapedScreenProps<'expository'>) {
  const { still } = screen;
  const { lines, translation } = experience;
  const { colors } = useTheme();
  const room = useRoom({ art: 0.58 });
  const pen = usePen(useFlow(still));
  const steps = useSteps({ count: lines.length, way: 'up', reach: REACH, still });
  const { at, step } = steps;
  const art = centered(room.art, Measure.dialog, Math.min(room.art.height, 440));
  const sheet = { x: art.x + ROLL.end, y: art.y + ROLL.tall / 2, width: art.width - ROLL.end * 2, height: art.height - ROLL.tall };
  const gap = sheet.height / 3.1;
  const box = { width: sheet.width - Spacing['8'], height: gap - Spacing['2'] };
  const sizes = useFitted(useMemo(() => lines.map(({ line }) => [quote(line.text)]), [lines]), box);
  const face = presetFor('quote', sizes.quote, sizes.own);
  const pages = useMemo(() => {
    const cited = citedIn(reference, translation);
    return lines.map(({ line, means }) => [own(means), from(cited.verse(line.verse))]);
  }, [lines, reference, translation]);
  const says = `${lines[step].line.text} ${lines[step].means}`;

  return (
    <MethodFrame screen={screen} cue={steps.done ? 'You read it the way it was written.' : 'Roll the scroll up, a line at a time.'} says={says} done={steps.done} onAgain={steps.again} testID="expository-screen">
      <View pointerEvents="none" style={[styles.sheet, { left: sheet.x, top: sheet.y, width: sheet.width, height: sheet.height, backgroundColor: colors.backgroundElevated }]}>
        {lines.map(({ line }, index) => (
          <Line key={index} index={index} at={at} gap={gap} middle={sheet.height / 2} text={line.text} face={face} ink={colors.text} />
        ))}
      </View>
      <Rolls rect={art} at={at} gap={gap} pen={pen} width={room.width} height={room.height} />
      <StackPages pages={pages} at={at} step={step} rect={room.words} axis="y" rest={room.aside ? 'center' : 'start'} />
      <StepSurface steps={steps} label="The scroll" value={says} />
    </MethodFrame>
  );
}

function Line({ index, at, gap, middle, text, face, ink }: { index: number; at: SharedValue<number>; gap: number; middle: number; text: string; face: object; ink: string }) {
  const place = useAnimatedStyle(() => {
    const away = index - at.value;
    return { opacity: Math.max(0, 1 - Math.abs(away) * 0.62), transform: [{ translateY: middle + away * gap - gap / 2 }] };
  }, [gap, index, middle]);
  return (
    <Animated.View style={[styles.line, { height: gap }, place]}>
      <Text maxFontSizeMultiplier={TextCap.display} style={[face, styles.words, { color: ink }]}>{text}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: { position: 'absolute', overflow: 'hidden' },
  line: { position: 'absolute', left: Spacing['4'], right: Spacing['4'], justifyContent: 'center' },
  words: { textAlign: 'center' },
});
