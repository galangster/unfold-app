import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AmbientMusicEntry } from '@/components/ambient/AmbientMusicEntry';
import { PressScale } from '@/components/ui/PressScale';
import { Corner } from '@/constants/radius';
import { PressOpacity, Spacing, Size, Stroke, Layer } from '@/constants/spacing';
import { useSideRail } from '@/hooks/useSideRail';
import { isAmbientAudioEnabled } from '@/lib/ambient-audio-feature';
import { useTheme } from '@/lib/theme';

/** One rounded group of rail buttons. `quiet` drops the card, so only the icons sit beside a reading. */
export function SideRailGroup({ children, quiet = false }: { children: ReactNode; quiet?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        sideRailGroupStyles.group,
        quiet ? sideRailGroupStyles.quiet : { backgroundColor: colors.backgroundElevated, borderColor: colors.border },
      ]}
    >
      {children}
    </View>
  );
}

/** Tools at the top of the rail, under the clock. Renders nothing where there is no rail. */
export function SideRailTools({ children }: { children: ReactNode }) {
  const rail = useSideRail();
  if (!rail) return null;
  return (
    <View
      testID="side-rail-tools"
      pointerEvents="box-none"
      style={[styles.tools, { top: rail.top, right: rail.right, width: rail.width }]}
    >
      {children}
    </View>
  );
}

/** Music and timer in the rail, for screens whose header holds them on other phones. */
export function SideRailAmbient() {
  if (!isAmbientAudioEnabled()) return null;
  return (
    <SideRailTools>
      <SideRailGroup>
        <AmbientMusicEntry placement="rail" />
      </SideRailGroup>
    </SideRailTools>
  );
}

/** One icon button in a rail group. */
export function SideRailButton({ icon, label, hint, testID, onPress }: {
  icon: ReactNode;
  label: string;
  hint?: string;
  testID?: string;
  onPress: () => void;
}) {
  return (
    <PressScale
      activeOpacity={PressOpacity.default}
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityShowsLargeContentViewer
      accessibilityLargeContentTitle={label}
      style={styles.button}
    >
      {icon}
    </PressScale>
  );
}

export const sideRailGroupStyles = StyleSheet.create({
  group: {
    alignSelf: 'stretch',
    borderRadius: Corner.rail,
    borderWidth: Stroke.hair,
    padding: Spacing['0.5'],
  },
  quiet: { backgroundColor: 'transparent', borderColor: 'transparent' },
});

const styles = StyleSheet.create({
  tools: { position: 'absolute', zIndex: Layer.rail, gap: Spacing['2'] },
  button: { minHeight: Size.touch, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
});
