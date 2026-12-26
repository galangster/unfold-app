/**
 * Unfold Design System — PictureBox
 * A picture of the night with a few words in it, and a way on. The words stand
 * at its foot, where the picture has faded into the ground, so they stay
 * readable over any of them. It is dark in every theme, like its pictures.
 */

import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { AppText as Text } from '@/components/ui/AppText';
import { Tracking } from '@/constants/fonts';
import { Corner } from '@/constants/radius';
import { PressOpacity, Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { TextCap, Type } from '@/constants/typography';
import { titleWithPeriod } from '@/lib/display-title';
import { AlwaysDarkTheme, useTheme } from '@/lib/theme';
import { PressScale } from './PressScale';
import { alpha } from './utils/alpha';

/** How wide a land's picture is for each point of its height. */
export const LAND_SHAPE = 720 / 600;
/** From where the picture is whole to where it is only ground. */
const GROUND = [0.24, 0.72] as const;

interface PictureBoxProps {
  /** A `require`d picture. */
  picture: number;
  title: string;
  line?: string;
  size?: 'sm' | 'md' | 'lg';
  /** How far along something is, from 0 to 1: a thread of light at the foot. */
  along?: number;
  /** The picture is taller than wide and stands in the box whole. */
  upright?: boolean;
  onPress: () => void;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function PictureBox(props: PictureBoxProps) {
  return <AlwaysDarkTheme><Box {...props} /></AlwaysDarkTheme>;
}

function Box({ picture, title, line, size = 'md', along, upright = false, onPress, accessibilityHint, testID, style }: PictureBoxProps) {
  const { colors } = useTheme();
  return (
    <PressScale
      activeOpacity={PressOpacity.soft}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={line ? `${titleWithPeriod(title)} ${line}` : title}
      accessibilityHint={accessibilityHint}
      testID={testID}
      style={[styles.box, { backgroundColor: colors.background, borderColor: alpha(colors.accent, Tint.line) }, style]}
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Image source={picture} style={upright ? styles.upright : styles.land} contentFit="cover" contentPosition="top" />
        <LinearGradient colors={[alpha(colors.background, 0), colors.background]} locations={GROUND} style={StyleSheet.absoluteFill} />
      </View>
      <Text style={[styles.title, TITLES[size], { color: colors.text }]} maxFontSizeMultiplier={TextCap.display}>{title}</Text>
      {line ? <Text style={[styles.line, { color: colors.textMuted }]} maxFontSizeMultiplier={TextCap.body}>{line}</Text> : null}
      {along === undefined ? null : (
        <View style={[styles.thread, { backgroundColor: alpha(colors.accent, Tint.line) }]}>
          <View style={[styles.along, { backgroundColor: colors.accent, width: `${Math.round(Math.min(1, Math.max(0, along)) * 100)}%` }]} />
        </View>
      )}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  box: {
    overflow: 'hidden',
    justifyContent: 'flex-end',
    paddingTop: Spacing[24],
    paddingHorizontal: Spacing[4],
    paddingBottom: Spacing[4],
    borderRadius: Corner.cardLead,
    borderCurve: 'continuous',
    borderWidth: Stroke.hair,
  },
  land: { width: '100%', aspectRatio: LAND_SHAPE },
  upright: { ...StyleSheet.absoluteFill },
  title: { letterSpacing: Tracking.snug },
  line: { ...Type.block.text.footnote, marginTop: Spacing['1.5'] },
  thread: { height: Stroke.ring, borderRadius: Corner.track, marginTop: Spacing[3], overflow: 'hidden' },
  along: { height: '100%', borderRadius: Corner.track },
});

const TITLES = StyleSheet.create({
  sm: { ...Type.block.title.lg },
  md: { ...Type.block.title.xl },
  lg: { ...Type.block.title.headline },
});
