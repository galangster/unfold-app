import { Arrive, Leave } from '@/lib/arrive';
import React from 'react';
import Animated from 'react-native-reanimated';
import { TodayCompanionBubble } from '@/components/home/TodayCompanionBubble';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import type { ColorTheme } from '@/constants/colors';

interface Props {
  colors: ColorTheme;
  onPress: () => void;
  message: string;
  icon: React.ReactNode;
  accentColor: string;
  delay?: number;
  label?: string;
  actionLabel?: string;
  onDismiss?: () => void;
}

export function NotificationCard({
  colors,
  onPress,
  message,
  icon,
  accentColor,
  delay = 150,
  label = 'Companion',
  actionLabel = 'Reflect',
  onDismiss,
}: Props) {
  const { entering, exiting } = useAccessibleAnimation();

  return (
    <Animated.View
      entering={entering(Arrive.soft(delay))}
      exiting={exiting(Leave.quick())}
    >
      <TodayCompanionBubble
        colors={colors}
        text={message}
        label={label}
        actionLabel={actionLabel}
        onPress={onPress}
        icon={icon}
        accentColor={accentColor}
        accessibilityLabel={`${label}: ${message}`}
        accessibilityHint={`Opens ${actionLabel.toLowerCase()} with the Companion`}
        onDismiss={onDismiss}
        dismissAccessibilityLabel={`Dismiss ${label.toLowerCase()} card`}
        dismissAccessibilityHint="Hides this optional check-in card for today"
      />
    </Animated.View>
  );
}
