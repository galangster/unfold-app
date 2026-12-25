import { createContext, useContext, useLayoutEffect, useMemo, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { AppText as Text } from '@/components/ui/AppText';
import { Travel } from '@/constants/animations';
import { TextCap } from '@/constants/typography';
import { useReadingFont } from '@/lib/useReadingFont';
import { useTheme } from '@/lib/theme';
import { Arrive, Leave } from '@/lib/arrive';
import { STACK_GAP, fitStacks, presetFor, type Line } from './fit';
import type { Rect } from './useRoom';

type Rest = 'start' | 'center' | 'end';
const REST = { start: 'flex-start', center: 'center', end: 'flex-end' } as const;
/** How far apart two pages are before neither can be seen. */
const APART = 2.1;

/** The words of one page, one under another, at sizes that suit every page of the method. */
function Words({ lines, sizes, align, ink }: { lines: readonly Line[]; sizes: { quote: number; own: number }; align: 'center' | 'left'; ink?: string }) {
  const { colors } = useTheme();
  const readingFont = useReadingFont();
  return (
    <>
      {lines.map((line, index) => (
        <Text
          key={index}
          maxFontSizeMultiplier={line.kind === 'quote' ? TextCap.display : TextCap.body}
          style={[
            presetFor(line.kind, sizes.quote, sizes.own),
            line.kind === 'own' ? { fontFamily: readingFont.body } : null,
            { textAlign: align, color: line.kind === 'from' ? colors.textMuted : ink ?? colors.text },
          ]}
        >
          {line.text}
        </Text>
      ))}
    </>
  );
}

interface StackProps {
  rect: Rect;
  rest?: Rest;
  align?: 'center' | 'left';
  ink?: string;
}

/** Called by words that don't fit this window at any size, so that the reader gets the plain page, which scrolls. */
export const TooLong = createContext<() => void>(() => undefined);

/** The sizes at which every one of these pages fits, at the reader's own text size. `otherwise` is for a screen that has its own way when they don't. */
export function useFitted(pages: readonly (readonly Line[])[], { width, height }: Pick<Rect, 'width' | 'height'>, otherwise = false) {
  const { fontScale } = useWindowDimensions();
  const tooLong = useContext(TooLong);
  const sizes = useMemo(() => fitStacks(pages, width, height, fontScale), [fontScale, height, pages, width]);
  useLayoutEffect(() => { if (!sizes.fits && !otherwise) tooLong(); }, [otherwise, sizes.fits, tooLong]);
  return sizes;
}

/**
 * One page of words that changes as a whole: the old ones go before the new ones
 * come. `all` is every page there will be. With no `lines` yet nothing is drawn,
 * but `all` is already measured, so words that come last don't find out late that
 * they have no room.
 */
export function Stack({ lines, all, rect, rest = 'center', align = 'center', ink, name, still }: StackProps & { lines: readonly Line[] | null; all?: readonly (readonly Line[])[]; name: string | number; still: boolean }) {
  const pages = useMemo(() => all ?? [lines ?? []], [all, lines]);
  const sizes = useFitted(pages, rect);
  if (!lines) return null;
  return (
    <View pointerEvents="none" style={[styles.at, { left: rect.x, top: rect.y, width: rect.width, height: rect.height }]}>
      <Animated.View key={name} entering={still ? undefined : Arrive.soft()} exiting={still ? undefined : Leave.quick()} style={[styles.page, { justifyContent: REST[rest] }]}>
        <Words lines={lines} sizes={sizes} align={align} ink={ink} />
      </Animated.View>
    </View>
  );
}

/** Pages of words that follow the finger: each fades and drifts as `at` goes past it. Only the ones that can be seen are there. */
export function StackPages({ pages, at, step, rect, rest = 'center', align = 'center', ink, axis }: StackProps & {
  pages: readonly (readonly Line[])[];
  at: SharedValue<number>;
  step: number;
  axis: 'x' | 'y';
}) {
  const sizes = useFitted(pages, rect);
  return (
    <View pointerEvents="none" style={[styles.at, { left: rect.x, top: rect.y, width: rect.width, height: rect.height }]}>
      {pages.map((lines, index) => (Math.abs(index - step) > 1 ? null : (
        <Passing key={index} index={index} at={at} axis={axis} rest={rest} hidden={index !== step}><Words lines={lines} sizes={sizes} align={align} ink={ink} /></Passing>
      )))}
    </View>
  );
}

function Passing({ index, at, axis, rest, hidden, children }: { index: number; at: SharedValue<number>; axis: 'x' | 'y'; rest: Rest; hidden: boolean; children: ReactNode }) {
  const passing = useAnimatedStyle(() => {
    const away = index - at.value;
    const by = away * Travel.place * 2;
    return { opacity: Math.max(0, 1 - Math.abs(away) * APART), transform: [axis === 'x' ? { translateX: by } : { translateY: by }] };
  }, [axis, index]);
  return (
    <Animated.View accessibilityElementsHidden={hidden} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'} style={[styles.page, { justifyContent: REST[rest] }, passing]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  at: { position: 'absolute' },
  page: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, gap: STACK_GAP },
});
