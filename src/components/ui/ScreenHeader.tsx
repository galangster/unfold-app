import React from 'react';
import { StyleSheet, View } from 'react-native';
import { CaretLeftIcon } from '@/components/icons';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { IconSize, PressOpacity, Spacing } from '@/constants/spacing';
import { PAGE_FRAME } from '@/lib/adaptive-layout';
import { useTheme } from '@/lib/theme';
import { AppText as Text } from './AppText';
import { PressScale } from './PressScale';

type ScreenHeaderProps = {
  title: string;
  onBack: () => void;
  /** Controls on the right, such as search. */
  right?: React.ReactNode;
  /** Ink for a page with its own ground, such as the library. */
  color?: string;
  backLabel?: string;
  backTestID?: string;
};

/** The back button and title at the top of every screen that opens from another one. */
export function ScreenHeader({ title, onBack, right, color, backLabel = 'Go back', backTestID }: ScreenHeaderProps) {
  const { colors } = useTheme();
  const ink = color ?? colors.text;
  return (
    <View style={[PAGE_FRAME, styles.row]}>
      <PressScale
        activeOpacity={PressOpacity.default}
        onPress={onBack}
        style={styles.back}
        testID={backTestID}
        accessibilityRole="button"
        accessibilityLabel={backLabel}
      >
        <CaretLeftIcon size={IconSize['2xl']} color={ink} weight="light" />
      </PressScale>
      <Text accessibilityRole="header" style={[styles.title, { color: ink }]}>
        {title}
      </Text>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: Spacing['3'],
    paddingVertical: Spacing['1'],
  },
  back: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  title: {
    flex: 1,
    fontFamily: FontFamily.display,
    fontSize: FontSize.headline,
    lineHeight: Leading[34],
    marginLeft: Spacing['1'],
  },
});
