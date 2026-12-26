import { memo, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { runOnJS, useAnimatedReaction, useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { LightField } from '@/components/light/LightField';
import { SeriesPicture } from '@/components/light/SeriesPicture';
import { useFlow } from '@/components/light/useFlow';
import { River } from '@/constants/light';
import { Spacing } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { librarySkyGeometry, type LibrarySeries } from '@/lib/library-sky';
import { smartQuotes } from '@/lib/smart-quotes';
import { useTheme } from '@/lib/theme';
import { librarySkyEffect } from './library-sky-shader';

/** Pictures drawn on each side of the ones in view. */
const NEAR = 3;
/** Over how much of a side the river fades, where the window goes on past the sky, as beside the rail of a closed iPhone Duo. */
const ENDS = Spacing['16'];

const Picture = memo(function Picture({ item, x, y, wide, still, across, near, told, moved, onOpen, onOptions }: {
  item: LibrarySeries;
  x: number;
  y: number;
  wide: number;
  still: boolean;
  /** How wide the sky is that it stands in. */
  across: number;
  /** On the near bank of the river, the lower one. */
  near: boolean;
  told: SharedValue<number>;
  moved: SharedValue<number>;
  onOpen: (item: LibrarySeries) => void;
  onOptions: (item: LibrarySeries) => void;
}) {
  const { colors } = useTheme();
  const { series, figure, kept, drew, state } = item;
  const title = smartQuotes(series.title);
  const depth = still ? 0 : near ? River.near : River.far;
  const comes = useAnimatedStyle(() => {
    const at = x + wide / 2;
    const reached = Math.min(1, Math.max(0, (told.value - 0.06 - Math.min(1, at / across) * 0.5) / 0.4));
    return { opacity: reached * reached * (3 - 2 * reached), transform: [{ translateX: (at - moved.value - across / 2) * depth }] };
  });
  return (
    <Animated.View style={[styles.picture, { left: x, top: y, width: wide }, comes]}>
      <PressScale
        onPress={() => onOpen(item)}
        onLongPress={() => onOptions(item)}
        accessibilityRole="button"
        accessibilityLabel={[title, state, drew ? `Its days drew ${figure.name}` : null].filter(Boolean).join('. ')}
        accessibilityHint="Opens the series"
        accessibilityActions={[{ name: 'options', label: 'Series options' }]}
        onAccessibilityAction={(event) => { if (event.nativeEvent.actionName === 'options') onOptions(item); }}
        testID={`library-picture-${series.id}`}
        style={styles.press}
      >
        <SeriesPicture figure={figure} width={wide} kept={kept} next={item.current ? kept.indexOf(false) : undefined} />
        <Text numberOfLines={2} maxFontSizeMultiplier={TextCap.label} style={[styles.title, { color: item.current ? colors.accent : colors.text }]}>{title}</Text>
      </PressScale>
    </Animated.View>
  );
});

/**
 * Every series a reader has begun, as the picture its days drew, along one river
 * of light. The one being read now comes first, and a finger takes the sky along.
 */
export function LibrarySky({ items, width, room, away = false, onOpen, onOptions }: {
  items: readonly LibrarySeries[];
  width: number;
  /** How tall the page is, which decides how tall the sky can be. */
  room: number;
  /** Scrolled out of view, where nothing needs to move. */
  away?: boolean;
  onOpen: (item: LibrarySeries) => void;
  onOptions: (item: LibrarySeries) => void;
}) {
  const { reducedMotion } = useAccessibleAnimation();
  const sky = useMemo(() => librarySkyGeometry(width, room), [room, width]);
  const { left, right } = useSafeAreaInsets();
  const seconds = useFlow(reducedMotion || away);
  const moved = useSharedValue(0);
  const told = useSharedValue(reducedMotion ? 1 : 0);
  useEffect(() => {
    told.value = reducedMotion ? 1 : withTiming(1, River.comes);
  }, [reducedMotion, told]);
  const uniforms = useDerivedValue(() => ({ u_x: reducedMotion ? 0 : moved.value, u_told: told.value, u_ends: [left > 0 ? ENDS : 0, right > 0 ? ENDS : 0] }));
  const onScroll = useAnimatedScrollHandler((event) => { moved.value = event.contentOffset.x; });
  const { step } = sky;
  const [first, setFirst] = useState(0);
  useAnimatedReaction(() => Math.max(0, Math.floor(moved.value / step)), (now, before) => {
    if (now !== before) runOnJS(setFirst)(now);
  });
  const seen = Math.ceil(width / step) + 1;
  const from = Math.max(0, first - NEAR);

  return (
    <View style={{ width, height: sky.height }} testID="library-sky">
      <LightField effect={librarySkyEffect()} width={width} height={sky.height} seconds={seconds} uniforms={uniforms} />
      <Animated.ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        decelerationRate="normal"
        contentContainerStyle={{ width: Math.max(width, sky.reach(items.length)), height: sky.height }}
      >
        {items.slice(from, first + seen + NEAR).map((item, at) => {
          const spot = sky.spot(from + at);
          return <Picture key={item.series.id} item={item} x={spot.x} y={spot.y} wide={spot.width} still={reducedMotion} across={width} near={(from + at) % 2 === 1} told={told} moved={moved} onOpen={onOpen} onOptions={onOptions} />;
        })}
      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  picture: { position: 'absolute' },
  press: { alignItems: 'center' },
  title: { ...Type.block.title.body, textAlign: 'center', marginTop: -Spacing['1'], paddingHorizontal: Spacing['3'] },
});
