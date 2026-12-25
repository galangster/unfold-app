/**
 * Unfold Design System — FloatingBar
 * A bar that stays at the foot of the page until it is used or closed, such as
 * the way back to a reading. It clears the lamp and the music player.
 */

import React from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { Layer, Size, Spacing } from '@/constants/spacing';
import { useFloatingPlace } from '@/hooks/useFloatingPlace';
import { CloseButton } from './CloseButton';
import { FloatingSurface } from './FloatingSurface';

interface FloatingBarProps extends ViewProps {
  onClose: () => void;
  /** What closing it lets go of, such as "Dismiss return to reading". */
  closeLabel: string;
  closeTestID?: string;
  /** In a stack of its own, such as over the player, it is already placed. */
  placed?: boolean;
}

export function FloatingBar({ onClose, closeLabel, closeTestID, placed = false, children, style, ...rest }: FloatingBarProps) {
  const { left, width, bottom } = useFloatingPlace();
  const bar = (
    <FloatingSurface {...rest} style={[styles.bar, style]}>
      <View style={styles.content}>{children}</View>
      <CloseButton onPress={onClose} accessibilityLabel={closeLabel} testID={closeTestID} />
    </FloatingSurface>
  );
  if (placed) return bar;
  return <View pointerEvents="box-none" style={[styles.place, { left, width, bottom }]}>{bar}</View>;
}

const styles = StyleSheet.create({
  place: { position: 'absolute', zIndex: Layer.float },
  bar: { flexDirection: 'row', alignItems: 'center', gap: Spacing[2], minHeight: Size.touch, padding: Spacing[2] },
  content: { flex: 1 },
});
