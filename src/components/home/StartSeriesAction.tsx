import { StyleSheet, TouchableOpacity } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { PlusIcon } from '@/components/icons';
import { ExclusiveOfferSheet } from '@/components/ExclusiveOfferSheet';
import { FontFamily, FontSize } from '@/constants/fonts';
import { useCreationGate } from '@/hooks/useCreationGate';
import { useStartNewSeries } from '@/hooks/useStartNewSeries';
import { useTheme } from '@/lib/theme';
import { IconSize, Spacing, PressOpacity, Size } from '@/constants/spacing';

interface StartSeriesActionProps {
  /** `button` leads an empty page. `link` sits quietly under a series in progress. */
  variant?: 'link' | 'button';
}

export function StartSeriesAction({ variant = 'link' }: StartSeriesActionProps) {
  const { colors } = useTheme();
  const { gate, showExclusiveOffer, dismissOffer, handleOfferVerifiedExit } = useCreationGate();
  const start = useStartNewSeries(gate);
  return (
    <>
      {variant === 'button' ? (
        <Button
          size="lg"
          label="Start a new series"
          testID="book-start-first-series"
          onPress={start}
          style={styles.lead}
        />
      ) : (
        <TouchableOpacity
          activeOpacity={PressOpacity.default}
          accessibilityRole="button"
          accessibilityLabel="Start a new devotional series"
          accessibilityHint="Your current series stays available until the new one is ready"
          testID="book-start-new-series"
          onPress={start}
          style={styles.button}
        >
          <PlusIcon size={IconSize.md} color={colors.accent} />
          <AppText style={[styles.label, { color: colors.text }]}>Start a new series</AppText>
        </TouchableOpacity>
      )}
      {showExclusiveOffer && (
        <ExclusiveOfferSheet
          visible
          onDismiss={dismissOffer}
          onPurchaseSuccess={handleOfferVerifiedExit}
          surface="churned_sheet"
          context="churned"
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  lead: { marginTop: Spacing[6] },
  button: {
    minHeight: Size.large,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['1.5'],
    paddingHorizontal: Spacing[3],
  },
  label: { fontFamily: FontFamily.uiMedium, fontSize: FontSize.sm, flexShrink: 1, textAlign: 'center' },
});
