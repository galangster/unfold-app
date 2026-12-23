import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Passage, Travel } from '@/constants/animations';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';

/** Where it comes from, and goes back to. */
export type PresenceFrom = 'below' | 'above' | 'place';

interface PresenceProps {
  visible: boolean;
  /** `place` only fades. */
  from?: PresenceFrom;
  /** Play the arrival on first render too. */
  appear?: boolean;
  /** Called when it has fully arrived: the moment for a vibration. */
  onArrive?: () => void;
  /** Called when it has fully gone. */
  onLeave?: () => void;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const OFFSET: Record<PresenceFrom, number> = { below: Travel.rise, above: -Travel.rise, place: 0 };

/**
 * Something that comes and goes. It leaves the way it came, stays on screen
 * until it has gone, and turns around halfway if `visible` changes back.
 * While leaving it can't be tapped or read by VoiceOver.
 *
 * Under Reduce Motion it fades without moving.
 */
export function Presence({ visible, from = 'below', appear = true, onArrive, onLeave, children, style, testID }: PresenceProps) {
  const { reducedMotion } = useAccessibleAnimation();
  const [mounted, setMounted] = useState(visible);
  const shown = useSharedValue(visible && !appear ? 1 : 0);
  const settled = useRef(visible && !appear);
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (!mounted) return;
    // Already in place on first render: nothing moves and nothing has arrived.
    if (settled.current && visible) return;
    settled.current = false;
    const gone = () => {
      setMounted(false);
      onLeave?.();
    };
    const timing = reducedMotion ? Passage.still : visible ? Passage.arrive : Passage.leave;
    shown.value = withTiming(visible ? 1 : 0, timing, (finished) => {
      if (!finished) return;
      if (!visible) runOnJS(gone)();
      else if (onArrive) runOnJS(onArrive)();
    });
    // The callbacks are read when a move starts; a new one must not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, reducedMotion, shown, visible]);

  const offset = reducedMotion ? 0 : OFFSET[from];
  const moving = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateY: (1 - shown.value) * offset }],
  }));

  if (!mounted) return null;
  return (
    <Animated.View
      testID={testID}
      style={[style, moving]}
      pointerEvents={visible ? 'auto' : 'none'}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
    >
      {children}
    </Animated.View>
  );
}
