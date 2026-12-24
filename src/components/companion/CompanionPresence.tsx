/**
 * CompanionPresence — carries the one companion between the page and the toolbar.
 *
 * Before a conversation it stands in the open page, close and lit, with its
 * greeting under it. When the reader begins to write, or a conversation opens,
 * it goes up to its place in the toolbar, so the face that greeted them is
 * plainly the one that answers.
 *
 * The face is drawn at its page size and made smaller in the toolbar, so its
 * edges stay sharp in both places.
 */
import { useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { Ease, Narrative } from '@/constants/animations';
import { Tint } from '@/constants/tint';

const GLIDE = { duration: Narrative.reveal, easing: Ease.glide } as const;

export function CompanionPresence({ toolbarSize, pageSize, drop, light, reducedMotion, children }: {
  toolbarSize: number;
  pageSize: number;
  /** How far below its toolbar place it stands, or null to stay in the toolbar. */
  drop: number | null;
  /** The color of its halo, which lights the page around it. */
  light: string;
  reducedMotion: boolean;
  /** The companion and its button, drawn at `pageSize`. */
  children: React.ReactNode;
}) {
  // 0 in the toolbar, 1 on the page. The distance is kept on the way back up.
  const near = useSharedValue(drop === null ? 0 : 1);
  const distance = useSharedValue(drop ?? 0);
  const wasNear = useRef(drop !== null);

  useEffect(() => {
    const isNear = drop !== null;
    if (drop !== null) {
      // Already there: the page moved under it, so it moves along.
      distance.value = reducedMotion || !wasNear.current ? drop : withTiming(drop, GLIDE);
    }
    near.value = reducedMotion ? Number(isNear) : withTiming(Number(isNear), GLIDE);
    wasNear.current = isNear;
  }, [drop, distance, near, reducedMotion]);

  const inToolbar = toolbarSize / pageSize;
  const place = useAnimatedStyle(() => ({
    transform: [
      { translateY: near.value * distance.value },
      { scale: inToolbar + near.value * (1 - inToolbar) },
    ],
  }));
  const glow = useAnimatedStyle(() => ({ opacity: near.value }));

  const inset = (toolbarSize - pageSize) / 2;
  const reach = pageSize * 2.6;
  return (
    <Animated.View style={[{ position: 'absolute', left: inset, top: inset, width: pageSize, height: pageSize }, place]}>
      <Animated.View pointerEvents="none" style={[styles.light, { inset: (pageSize - reach) / 2 }, glow]}>
        <Svg width={reach} height={reach}>
          <Defs>
            <RadialGradient id="companion-presence-light">
              <Stop offset="0" stopColor={light} stopOpacity={Tint.ring} />
              <Stop offset="0.35" stopColor={light} stopOpacity={Tint.wash} />
              <Stop offset="0.7" stopColor={light} stopOpacity={Tint.whisper} />
              <Stop offset="1" stopColor={light} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse cx={reach / 2} cy={reach / 2} rx={reach / 2} ry={reach / 2} fill="url(#companion-presence-light)" />
        </Svg>
      </Animated.View>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  light: { position: 'absolute' },
});
