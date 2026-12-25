import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import Animated from 'react-native-reanimated';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { PressScale } from '@/components/ui/PressScale';
import { Corner } from '@/constants/radius';
import { Glow } from '@/constants/shadows';
import { Spacing } from '@/constants/spacing';
import { Tracking } from '@/constants/fonts';
import { Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive } from '@/lib/arrive';
import { useYearChoice } from '@/lib/church-year-choice';
import { DOOR_PICTURES } from '@/lib/doors/pictures';
import { doorReader } from '@/lib/doors/reader';
import { suggestDoors } from '@/lib/doors/suggest';
import { Touch } from '@/lib/haptics';
import { useUnfoldStore } from '@/lib/store';
import { AlwaysDarkTheme, useTheme } from '@/lib/theme';

/** Tall enough to see the door whole. */
const PICTURE = { height: 260, width: 195 };

/**
 * The way from Today to a reader's next series: the first of the doors picked
 * for them, a little open. It is night around them in every theme.
 */
export function DoorsCard({ onChooseOther }: {
  /** Shown as a second way on, where Today has no other. */
  onChooseOther?: () => void;
}) {
  return <AlwaysDarkTheme><Card onChooseOther={onChooseOther} /></AlwaysDarkTheme>;
}

function Card({ onChooseOther }: { onChooseOther?: () => void }) {
  const { colors } = useTheme();
  const { entering } = useAccessibleAnimation();
  const router = useRouter();
  const devotionals = useUnfoldStore((state) => state.devotionals);
  const currentDevotionalId = useUnfoldStore((state) => state.currentDevotionalId);
  const checkIns = useUnfoldStore((state) => state.checkIns);
  const bibleHighlights = useUnfoldStore((state) => state.bibleHighlights);
  const year = useYearChoice((state) => state.keep);
  const [first] = useMemo(
    () => suggestDoors(doorReader({ devotionals, currentDevotionalId, checkIns, bibleHighlights }, year), new Date()),
    [bibleHighlights, checkIns, currentDevotionalId, devotionals, year],
  );
  const open = () => {
    Touch.press();
    router.push('/doors');
  };
  return (
    <Animated.View entering={entering(Arrive.soft())} style={[styles.card, { backgroundColor: colors.background, shadowColor: colors.accent }]}>
      <PressScale onPress={open} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Image source={DOOR_PICTURES[first.place]} style={styles.picture} contentFit="contain" />
      </PressScale>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>Doors for you</Text>
      <Text style={[styles.line, { color: colors.textMuted }]}>{`${first.name}, and four more picked for you.`}</Text>
      <Button variant="soft" size="lg" fullWidth haptic={false} label="See what’s next" onPress={open} accessibilityHint="Shows five series picked for you, each behind its own door" />
      {onChooseOther ? (
        <View style={styles.other}>
          <Button variant="ghost" quiet haptic={false} label="Choose my own" onPress={onChooseOther} accessibilityHint="Opens the new series questions instead" />
        </View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing[6], borderRadius: Corner.cardLead, ...Glow.card },
  picture: { ...PICTURE, alignSelf: 'center', marginBottom: Spacing[4] },
  title: { ...Type.block.title.headline, letterSpacing: Tracking.snug, textAlign: 'center', marginBottom: Spacing[2] },
  line: { ...Type.read.text.subhead, textAlign: 'center', marginBottom: Spacing[6] },
  other: { alignItems: 'center', marginTop: Spacing[1] },
});
