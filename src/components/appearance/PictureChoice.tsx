import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { FontFamily } from '@/constants/fonts';
import { Corner } from '@/constants/radius';
import { Gap, Spacing, Stroke } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useTheme } from '@/lib/theme';
import { ChosenRing } from './ChosenRing';

interface PictureChoiceProps {
  label: string;
  /** What VoiceOver says, where the name alone is not enough. */
  spokenLabel?: string;
  chosen: boolean;
  onPress: () => void;
  testID?: string;
  /** The size and ground of the picture's frame. */
  frame: StyleProp<ViewStyle>;
  /** The picture. */
  children: ReactNode;
}

/** A setting drawn as what it gives, with its name under it. Several stand side by side in `PictureChoices`. */
export function PictureChoice({ label, spokenLabel = label, chosen, onPress, testID, frame, children }: PictureChoiceProps) {
  const { colors } = useTheme();
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spokenLabel}
      accessibilityState={{ selected: chosen }}
      testID={testID}
      style={styles.choice}
    >
      <View style={[styles.frame, { borderColor: colors.border }, frame]}>
        {children}
        <ChosenRing chosen={chosen} color={colors.accent} style={styles.ring} />
      </View>
      <Text style={[styles.name, { color: chosen ? colors.text : colors.textMuted, fontFamily: chosen ? FontFamily.uiMedium : FontFamily.ui }]}>
        {label}
      </Text>
    </PressScale>
  );
}

export function PictureChoices({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Gap.inside },
  choice: { flex: 1, gap: Spacing['1.5'] },
  frame: { borderRadius: Corner.cardNested, borderWidth: Stroke.line, overflow: 'hidden' },
  ring: { borderRadius: Corner.cardNested - Stroke.line },
  name: { ...Type.block.text.footnote, textAlign: 'center' },
});
