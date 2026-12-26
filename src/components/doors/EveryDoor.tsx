import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Measure, Page, Spacing } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive, Leave } from '@/lib/arrive';
import { DOORS } from '@/lib/doors/catalog';
import { DOOR_PICTURES } from '@/lib/doors/pictures';
import { Touch } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';

/** A picture is about this wide, and as many stand in a row as fit. */
const ABOUT = 130;
/** Width over height of a picture. */
const PICTURE = 0.75;

/** All twenty doors at once, small, to go to one directly. */
export function EveryDoor({ onChoose, onBack }: { onChoose: (index: number) => void; onBack: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { entering, exiting } = useAccessibleAnimation();
  const across = Math.min(width - insets.left - insets.right, 2 * Measure.page) - 2 * Page.gutter;
  const columns = Math.max(3, Math.min(6, Math.floor(across / ABOUT)));
  const each = Math.floor(across / columns);
  return (
    <Animated.View entering={entering(Arrive.page())} exiting={exiting(Leave.quick())} accessibilityViewIsModal style={[StyleSheet.absoluteFill, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader onBack={onBack} spansPages />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingLeft: insets.left, paddingRight: insets.right, paddingBottom: insets.bottom + Spacing[8] }}>
        <View style={[styles.page, { width: each * columns }]}>
          <Text accessibilityRole="header" style={[Typography.onboardingHeadline, styles.title, { color: colors.text }]}>Every door</Text>
          <View style={styles.grid}>
            {DOORS.map(({ place, name, line }, index) => (
              <PressScale key={place} onPress={() => { Touch.select(); onChoose(index); }} accessibilityRole="button" accessibilityLabel={name} accessibilityHint={line} style={[styles.door, { width: each }]}>
                <Image source={DOOR_PICTURES[place]} style={styles.picture} contentFit="cover" />
                <Text style={[styles.name, { color: colors.text }]}>{name}</Text>
              </PressScale>
            ))}
          </View>
        </View>
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  page: { alignSelf: 'center' },
  title: { marginBottom: Spacing[4] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing[4] },
  door: { alignItems: 'center' },
  picture: { width: '100%', aspectRatio: PICTURE },
  name: { ...Type.block.medium.footnote, textAlign: 'center', paddingHorizontal: Spacing[1] },
});
