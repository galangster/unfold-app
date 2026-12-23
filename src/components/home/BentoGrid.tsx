import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { CaretRightIcon } from '@/components/icons';
import { FontFamily, FontSize } from '@/constants/fonts';
import { Spacing, PressOpacity, IconSize, IconWeight, Page } from '@/constants/spacing';
import { Corner } from '@/constants/radius';
import { Delay, Duration, Ease } from '@/constants/animations';
import { useTheme } from '@/lib/theme';
import { GlassSurface } from '@/components/ui/GlassSurface';

import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Touch } from '@/lib/haptics';

const LABEL_TEXT_MAX_SCALE = 1.16;

export function BentoGrid() {
  const { colors } = useTheme();
  const router = useRouter();
  const { entering } = useAccessibleAnimation();

  const items = [
    {
      label: 'Past devotionals',
      pathname: '/(tabs)/(today)/past-devotionals',
      params: { from: 'home' },
    },
    {
      label: 'Saved',
      pathname: '/(tabs)/(journal)',
      params: { segment: 'saved' },
    },
  ];

  return (
    <Animated.View
      entering={entering(FadeIn.duration(Duration.normal).delay(Delay.sm).easing(Ease.out))}
      style={styles.container}
    >
      <View style={styles.row}>
        {items.map((item) => (
          <TouchableOpacity
            key={item.label}
            activeOpacity={PressOpacity.default}
            onPress={() => {
              Touch.tap();
              router.push({ pathname: item.pathname as any, params: { ...item.params, at: String(Date.now()) } });
            }}
            accessibilityRole="button"
            accessibilityLabel={`Open ${item.label}`}
            accessibilityHint="Opens this section from the Today tab"
            style={styles.pressable}
          >
            <GlassSurface radius={Corner.cardPanel} style={styles.box}>
              <Text
                style={[styles.label, { color: colors.text }]}
                numberOfLines={2}
                maxFontSizeMultiplier={LABEL_TEXT_MAX_SCALE}
              >
                {item.label}
              </Text>
              <CaretRightIcon size={IconSize.sm} color={colors.textSubtle} weight={IconWeight.base} />
            </GlassSurface>
          </TouchableOpacity>
        ))}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: Page.gutter,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing['2'],
  },
  pressable: {
    flex: 1,
  },
  box: {
    flex: 1,
    minHeight: 58,
    paddingVertical: Spacing['3'],
    paddingHorizontal: Spacing['3'],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing['2'],
  },
  label: {
    flexShrink: 1,
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.xs,
  },
});
