/**
 * Unfold Design System — Toast
 * A short word at the foot of the page that leaves by itself: what was done,
 * and one thing to do about it, such as Undo. With an action it shows how long
 * the offer stands. It clears the lamp and the music player.
 *
 * `message` is what shows; null means nothing to say. A new message, or a new
 * `offer`, starts the time again.
 */

import React, { useEffect } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { TimeLeft } from '@/components/light/TimeLeft';
import { Hold } from '@/constants/animations';
import { Corner } from '@/constants/radius';
import { IconSize, IconWeight, Layer, Measure, Reach, Size, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useAutoHide } from '@/hooks/useAutoHide';
import { useFloatingPlace } from '@/hooks/useFloatingPlace';
import { Arrive, Leave } from '@/lib/arrive';
import { useTheme } from '@/lib/theme';
import { AppText as Text } from './AppText';
import { FloatingSurface } from './FloatingSurface';
import { PressFade } from './PressFade';
import { renderIcon } from './utils';

/** Clears a toast with an action, or a bar with a button. */
const ABOVE = Size.rowLarge + Spacing[2];

export interface ToastAction {
  label: string;
  onPress: () => void;
  /** When the word alone does not say what happens. */
  accessibilityLabel?: string;
}

interface ToastProps {
  message: string | null;
  onHide: () => void;
  icon?: React.ReactNode;
  action?: ToastAction;
  /** How long it stays (ms). Longer with an action, unless set. */
  duration?: number;
  /** Changes when the same words are a new offer, such as a second highlight. */
  offer?: string | number;
  /** Another toast or bar already stands at the foot of the page: this one goes above it. */
  raised?: boolean;
  /** Takes its own place in the layout instead of floating over what is there. */
  inline?: boolean;
  testID?: string;
}

export function Toast({ message, onHide, icon, action, duration = action ? Hold.undo : Hold.notice, offer, raised = false, inline = false, testID }: ToastProps) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const { left, width, bottom } = useFloatingPlace({ maxWidth: Measure.panel });
  const shown = message !== null;
  const turn = `${offer ?? ''}|${message ?? ''}`;

  useAutoHide(shown, duration, onHide, turn);

  // Android reads a live region by itself.
  useEffect(() => {
    if (message !== null && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
  }, [message, turn]);

  if (!shown) return null;

  return (
    <Animated.View
      entering={reducedMotion ? undefined : Arrive.rise()}
      exiting={reducedMotion ? undefined : Leave.drop()}
      pointerEvents={action ? 'box-none' : 'none'}
      style={inline ? styles.inline : [styles.floating, { left, width, bottom: raised ? bottom + ABOVE : bottom }]}
    >
      <FloatingSurface
        testID={testID}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={[styles.surface, action ? styles.offer : null]}
      >
        {renderIcon(icon, { size: IconSize.md, color: colors.accent, weight: IconWeight.on })}
        <Text style={[styles.message, action ? styles.fill : null, { color: colors.text }]}>{message}</Text>
        {action ? (
          <PressFade
            onPress={action.onPress}
            hitSlop={Reach.close}
            accessibilityRole="button"
            accessibilityLabel={action.accessibilityLabel ?? action.label}
            style={styles.action}
          >
            <Text style={[styles.actionLabel, { color: colors.accent }]}>{action.label}</Text>
          </PressFade>
        ) : null}
        {action ? (
          <View pointerEvents="none" style={styles.foot}>
            <TimeLeft key={turn} duration={duration} color={colors.accent} />
          </View>
        ) : null}
      </FloatingSurface>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  floating: { position: 'absolute', alignItems: 'center', zIndex: Layer.toast },
  inline: { marginHorizontal: Spacing[4], marginVertical: Spacing[3] },
  surface: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['2.5'],
    minHeight: Size.touch,
    maxWidth: '100%',
    paddingHorizontal: Spacing[5],
    paddingVertical: Spacing['2.5'],
  },
  offer: { width: '100%', minHeight: Size.field, paddingVertical: Spacing[1] },
  message: { ...Type.block.text.sm, flexShrink: 1 },
  fill: { flex: 1 },
  action: { minHeight: Size.touch, justifyContent: 'center', paddingLeft: Spacing[2] },
  actionLabel: { ...Type.line.medium.sm },
  // The line follows the notice's own corners; the notice keeps its shadow.
  foot: { ...StyleSheet.absoluteFill, borderRadius: Corner.toast, overflow: 'hidden' },
});
