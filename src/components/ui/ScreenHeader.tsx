import React from 'react';
import { StyleSheet, View } from 'react-native';
import { CaretLeftIcon } from '@/components/icons';
import { IconSize, PressOpacity, Spacing, IconWeight, Size } from '@/constants/spacing';
import { PAGE_FRAME } from '@/lib/adaptive-layout';
import { useTheme } from '@/lib/theme';
import { AppText as Text } from './AppText';
import { Typography } from '@/constants/typography';
import { PressScale } from './PressScale';

type ScreenHeaderProps = {
  /** Leave out when the page below carries its own title. */
  title?: string;
  /** Leave out on a page that stands beside the one with the way back. */
  onBack?: () => void;
  /** Controls on the right, such as search. */
  right?: React.ReactNode;
  /** Ink for a page with its own ground, such as the library. */
  color?: string;
  backLabel?: string;
  backTestID?: string;
  /** In place of a title, such as a search field. */
  children?: React.ReactNode;
  /** Set when the page below is wider than one page of words, such as two facing pages or a grid, so the header is as wide as it. */
  spansPages?: boolean;
  /** Puts the title and the right side in a part of the page's own, such as one that fades, while the way back stays. */
  within?: (rest: React.ReactNode) => React.ReactNode;
};

/** The back button and title at the top of every screen that opens from another one. */
export function ScreenHeader({ title, onBack, right, color, backLabel = 'Go back', backTestID, children, spansPages = false, within }: ScreenHeaderProps) {
  const { colors } = useTheme();
  const ink = color ?? colors.text;
  const rest = (
    <>
      {children ? <View style={styles.space}>{children}</View> : title ? (
        <Text accessibilityRole="header" style={[styles.title, { color: ink }]}>
          {title}
        </Text>
      ) : (
        <View style={styles.space} />
      )}
      {right}
    </>
  );
  return (
    <View style={[spansPages ? null : PAGE_FRAME, styles.row]}>
      {onBack ? <PressScale
        activeOpacity={PressOpacity.default}
        onPress={onBack}
        style={styles.back}
        testID={backTestID}
        accessibilityRole="button"
        accessibilityLabel={backLabel}
      >
        <CaretLeftIcon size={IconSize['2xl']} color={ink} weight={IconWeight.base} />
      </PressScale> : null}
      {within ? within(rest) : rest}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: Size.action,
    paddingHorizontal: Spacing['3'],
    paddingVertical: Spacing['1'],
  },
  back: { width: Size.touch, minHeight: Size.touch, alignItems: 'center', justifyContent: 'center' },
  space: { flex: 1 },
  title: {
    flex: 1,
    ...Typography.screenTitle,
    marginLeft: Spacing['1'],
  },
});
