import { Arrive } from '@/lib/arrive';
import React from 'react';
import { StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Animated from 'react-native-reanimated';
import { Spacing } from '@/constants/spacing';
import { TodayCompanionBubble } from '@/components/home/TodayCompanionBubble';
import { LinesToCome } from '@/components/light/LinesToCome';
import { useUnfoldStore } from '@/lib/store';
import { resolveCompanionLabel } from '@/lib/support-clarity';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import type { ColorTheme } from '@/constants/colors';
import { Type } from '@/constants/typography';

const THREAD_TO_COME = [
  { width: '84%', height: 9, gap: Spacing['2'] },
  { width: '58%', height: 9 },
] as const;

interface Props {
  colors: ColorTheme;
}

export function BridgeShimmer({ colors }: Props) {
  const { entering } = useAccessibleAnimation();
  const companionLabel = useUnfoldStore((s) => resolveCompanionLabel(s.user?.companionName, s.companionName));
  const loadingText = `${companionLabel} is gathering a thread for today…`;

  return (
    <Animated.View
      entering={entering(Arrive.page())}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`${companionLabel} is gathering a thread for today`}
      accessibilityValue={{ text: 'Preparing' }}
    >
      <TodayCompanionBubble colors={colors} text={loadingText}>
        <Text style={[styles.title, { color: colors.text }]}>{loadingText}</Text>
        <LinesToCome lines={THREAD_TO_COME} />
      </TodayCompanionBubble>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  title: {
    ...Type.block.text.subhead,
    marginBottom: Spacing['3'],
  },
});
