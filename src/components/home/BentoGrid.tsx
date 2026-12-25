import { Arrive } from '@/lib/arrive';
import { type ReactNode } from 'react';
import { View, StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import Animated from 'react-native-reanimated';
import { useRouter, type Href } from 'expo-router';
import { CaretRightIcon, PlusIcon } from '@/components/icons';
import { Spacing, IconSize, IconWeight, Page, Size } from '@/constants/spacing';
import { Corner } from '@/constants/radius';
import { Delay } from '@/constants/animations';
import { savedHref } from '@/lib/saved-link';
import { useTheme } from '@/lib/theme';
import { Button } from '@/components/ui/Button';
import { GlassSurface } from '@/components/ui/GlassSurface';

import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { YearRow } from '@/components/year/YearRow';
import { Touch } from '@/lib/haptics';
import { TextCap, Type } from '@/constants/typography';

export function BentoGrid({ onNewSeries, music }: {
  /** Offered here, under everything about today's reading. */
  onNewSeries?: () => void;
  music?: ReactNode;
}) {
  const { colors } = useTheme();
  const router = useRouter();
  const { entering } = useAccessibleAnimation();

  const items = [
    {
      label: 'Your library',
      wide: true,
      href: (): Href => ({ pathname: '/(tabs)/(today)/past-devotionals', params: { from: 'home', at: String(Date.now()) } }),
    },
    {
      label: 'Saved',
      wide: false,
      href: (): Href => savedHref(),
    },
  ];

  return (
    <Animated.View
      entering={entering(Arrive.soft(Delay.sm))}
      style={styles.container}
    >
      <View style={styles.rows}>
        <YearRow />
        <View style={styles.row}>
          {items.map((item) => (
            <PressFade
              key={item.label}
              onPress={() => {
                Touch.tap();
                router.push(item.href());
              }}
              accessibilityRole="button"
              accessibilityLabel={`Open ${item.label}`}
              accessibilityHint="Opens this section from the Today tab"
              style={item.wide ? styles.pressableWide : styles.pressable}
            >
              <GlassSurface radius={Corner.cardPanel} style={styles.box}>
                <Text
                  style={[styles.label, { color: colors.text }]}
                  numberOfLines={2}
                  maxFontSizeMultiplier={TextCap.label}
                >
                  {item.label}
                </Text>
                <CaretRightIcon size={IconSize.sm} color={colors.textSubtle} weight={IconWeight.base} />
              </GlassSurface>
            </PressFade>
          ))}
          {music ? <GlassSurface radius={Corner.cardPanel} style={styles.music}>{music}</GlassSurface> : null}
        </View>
      </View>
      {onNewSeries ? (
        <Button
          variant="ghost"
          quiet
          fullWidth
          haptic={false}
          label="Start a new series"
          icon={<PlusIcon />}
          onPress={onNewSeries}
          accessibilityLabel="Start a new devotional series"
          accessibilityHint="Your current series stays available until the new one is ready"
        />
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: Page.gutter,
    gap: Spacing['4'],
  },
  rows: {
    gap: Spacing['2'],
  },
  row: {
    flexDirection: 'row',
    gap: Spacing['2'],
  },
  pressable: {
    flex: 1,
  },
  // The longer name gets the room to stay on one line.
  pressableWide: {
    flex: 1.5,
  },
  box: {
    flex: 1,
    minHeight: Size.row,
    paddingVertical: Spacing['3'],
    paddingHorizontal: Spacing['3'],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing['2'],
  },
  music: { minWidth: 58, alignItems: 'center', justifyContent: 'center' },
  label: {
    flexShrink: 1,
    ...Type.line.medium.xs,
  },
});
