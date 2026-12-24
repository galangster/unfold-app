import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { CaretRightIcon, CrownIcon } from '@/components/icons';
import { LightPool } from '@/components/light/LightPool';
import { useLight } from '@/components/light/useLight';
import { AppText as Text } from '@/components/ui/AppText';
import { GesturePressFade } from '@/components/ui/GesturePressFade';
import { alpha } from '@/components/ui/utils/alpha';
import { Glowing } from '@/constants/light';
import { IconSize, IconWeight, Page, Size, Spacing } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { Type } from '@/constants/typography';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { Touch } from '@/lib/haptics';
import { logger } from '@/lib/logger';
import { useTheme } from '@/lib/theme';
import { getSettingsCardStyle } from './SettingsSectionHeader';

/** How far the light reaches past the crown it comes from. */
const POOL = Size.action * 5;

/** The way to Premium on You, for a reader who does not have it. */
export function PremiumDoor() {
  const router = useRouter();
  const { colors } = useTheme();
  const { light, mode } = useLight();
  // While the subscription is still being checked, a member would be offered what they have.
  if (usePremiumAccessPolicy() !== 'denied') return null;

  return (
    <View style={styles.block}>
      <GesturePressFade
        testID="premium-door"
        accessibilityRole="button"
        accessibilityLabel={`Premium. ${OFFER}`}
        onPress={() => {
          logger.log('[YOU] Premium banner tapped!');
          Touch.press();
          router.push('/paywall');
        }}
      >
        <View style={[getSettingsCardStyle(colors), styles.card, { borderColor: alpha(colors.accent, Tint.ring) }]}>
          <View pointerEvents="none" style={styles.pool}>
            <LightPool width={POOL} color={light} strength={Glowing.behindWords[mode]} />
          </View>
          <View style={styles.crown}>
            <CrownIcon size={IconSize['2xl']} color={colors.accent} weight={IconWeight.on} />
          </View>
          <View style={styles.words}>
            <Text style={[styles.title, { color: colors.text }]}>Premium</Text>
            <Text style={[styles.offer, { color: colors.textMuted }]}>{OFFER}</Text>
          </View>
          <CaretRightIcon size={IconSize.md} color={colors.accent} weight={IconWeight.base} />
        </View>
      </GesturePressFade>
    </View>
  );
}

const OFFER = 'Unlimited devotionals, and a rhythm from morning to night';

const styles = StyleSheet.create({
  block: { paddingHorizontal: Page.gutter },
  card: { flexDirection: 'row', alignItems: 'center', gap: Spacing['3.5'], padding: Spacing['4'], overflow: 'hidden' },
  crown: { width: Size.compact, alignItems: 'center' },
  // Centered on the crown.
  pool: { position: 'absolute', left: Spacing['4'] + Size.compact / 2 - POOL / 2, top: '50%', marginTop: Spacing['4'] - POOL / 2 },
  words: { flex: 1, minWidth: 0, gap: Spacing['0.5'] },
  title: { ...Type.line.title.xl },
  offer: { ...Type.block.text.footnote },
});
