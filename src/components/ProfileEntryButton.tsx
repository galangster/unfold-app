import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { LitRing } from '@/components/light/LitRing';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { alpha } from '@/components/ui/utils/alpha';
import { Radius } from '@/constants/radius';
import { Measure, Size, Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { TextCap, Type } from '@/constants/typography';
import { Touch } from '@/lib/haptics';
import { useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';

interface ProfileEntryButtonProps {
  /** The tab this button sits in, so You can lead back to it. A key of FROM_TO_ROUTE. */
  from: 'home' | 'bible' | 'companion' | 'journal' | 'study';
  testID?: string;
  /** Draws a ring around the picture, once today's reading is done. */
  lit?: boolean;
}

const FACE = 28;
/** A window narrower than this, counted in the reader's own text size, has no room for the name. */
export const NAMED_FROM = 340;

/** The reader's picture and first name, at the top of every main page. It opens You. */
export function ProfileEntryButton({ from, testID = 'profile-entry-button', lit = false }: ProfileEntryButtonProps) {
  const router = useRouter();
  const { colors } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const name = useUnfoldStore((s) => s.user?.name?.trim().split(/\s+/)[0]) || 'You';
  const named = width / fontScale >= NAMED_FROM;

  return (
    <PressFade
      testID={testID}
      accessibilityLabel={`${name}, your profile`}
      accessibilityRole="button"
      onPress={() => {
        Touch.tap();
        router.push(`/(tabs)/(you)?from=${from}`);
      }}
      style={styles.touch}
    >
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.pill, named && styles.named, { borderColor: alpha(colors.accent, Tint.bold), backgroundColor: alpha(colors.accent, Tint.wash) }]}
      >
        <View>
          <ProfileAvatar size={FACE} />
          <LitRing size={FACE} lit={lit} />
        </View>
        {named ? <Text numberOfLines={1} maxFontSizeMultiplier={TextCap.label} style={[styles.name, { color: colors.text }]}>{name}</Text> : null}
      </View>
    </PressFade>
  );
}

const styles = StyleSheet.create({
  touch: { minWidth: Size.touch, height: Size.touch, flexShrink: 1, alignItems: 'center', justifyContent: 'center' },
  // The ring around the picture lies on the pill's own edge.
  pill: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: Spacing['2'], padding: Spacing['1'], borderWidth: Stroke.line, borderRadius: Radius.full },
  named: { paddingRight: Spacing['3'] },
  name: { ...Type.line.text.footnote, flexShrink: 1, maxWidth: Measure.name },
});
