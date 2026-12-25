/**
 * Unfold Design System — FloatingSurface
 * What everything that floats over a page is made of: the music player, a
 * notice, a menu, a pop-up. One color, one edge, one shadow, and the thin line
 * of light that a sheet has along its top.
 *
 * It does not place itself or move. `useFloatingPlace` says where the foot of
 * the page is free; whatever moves it goes around it.
 */

import React from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { RimLight } from '@/components/light/RimLight';
import { Corner } from '@/constants/radius';
import { elevated } from '@/constants/shadows';
import { Stroke } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';

const CORNER = {
  /** A bar or a notice at the foot of the page. */
  bar: Corner.toast,
  menu: Corner.menu,
  dialog: Corner.cardLead,
} as const;

export function FloatingSurface({ shape = 'bar', style, children, ...rest }: ViewProps & { shape?: keyof typeof CORNER }) {
  const { colors, isDark } = useTheme();
  const borderRadius = CORNER[shape];
  return (
    <View
      {...rest}
      style={[
        { borderRadius, borderWidth: Stroke.hair, borderColor: colors.border, backgroundColor: colors.backgroundElevated },
        // Last: in the dark theme its ring is the edge.
        elevated('lg', isDark),
        style,
      ]}
    >
      {/* Follows the corners. The surface itself stays unclipped, or it loses its shadow. */}
      <View pointerEvents="none" style={[styles.light, { borderRadius }]}>
        <RimLight />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  light: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
});
