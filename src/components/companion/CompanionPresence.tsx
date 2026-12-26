/**
 * CompanionPresence — carries the one companion between the page and the toolbar.
 *
 * Before a conversation it stands in the open page, close, with its
 * greeting under it. When the reader begins to write, or a conversation opens,
 * it goes up to its place in the toolbar, so the face that greeted them is
 * plainly the one that answers.
 *
 * The face is drawn at its page size and made smaller in the toolbar, so its
 * edges stay sharp in both places.
 */
import { useEffect, useRef } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Ease, Narrative } from '@/constants/animations';

const GLIDE = { duration: Narrative.reveal, easing: Ease.glide } as const;

export function CompanionPresence({ toolbarSize, pageSize, drop, reducedMotion, children }: {
  toolbarSize: number;
  pageSize: number;
  /** How far below its toolbar place it stands, or null to stay in the toolbar. */
  drop: number | null;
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

  const inset = (toolbarSize - pageSize) / 2;
  return (
    <Animated.View style={[{ position: 'absolute', left: inset, top: inset, width: pageSize, height: pageSize }, place]}>
      {children}
    </Animated.View>
  );
}
