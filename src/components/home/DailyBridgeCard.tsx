import { Arrive } from '@/lib/arrive';
import React from 'react';
import Animated from 'react-native-reanimated';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { TodayCompanionBubble } from '@/components/home/TodayCompanionBubble';
import type { ColorTheme } from '@/constants/colors';

interface Props {
  text: string;
  colors: ColorTheme;
  onDismiss?: () => void;
  active?: boolean;
}

export function DailyBridgeCard({ text, colors, onDismiss, active }: Props) {
  const { entering } = useAccessibleAnimation();

  return (
    <Animated.View entering={entering(Arrive.soft())}>
      <TodayCompanionBubble
        colors={colors}
        text={text}
        active={active}
        onDismiss={onDismiss}
        dismissAccessibilityLabel="Dismiss bridge card"
        dismissAccessibilityHint="Hides this bridge text for today"
      />
    </Animated.View>
  );
}
