import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ReaderText } from '@/components/reading/ReaderText';
import { Sheet } from '@/components/ui/Sheet';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { useReturningReader } from '@/hooks/useReturningReader';
import { choseFreshStart, rememberFreshStart } from '@/lib/returning-reader';
import { useTheme } from '@/lib/theme';
import { ReturningReaderActions, ReturningSeriesSummary } from './ReturningReaderOffer';

// A purchase, or the reading it opens, is never interrupted.
const QUIET_STEPS: readonly string[] = [
  'devotionalSegue', 'readDevotional', 'threeStepPaywall', 'purchaseConfirmation',
];

/**
 * The same offer for a first sync that lands after the questions began. It
 * waits for the next step, so it never covers an answer being written.
 */
export function ReturningReaderSheet({ stepId, onContinue }: { stepId: string; onContinue: () => void }) {
  const returning = useReturningReader();
  const { colors } = useTheme();
  const [visible, setVisible] = useState(false);
  const [carryingOn, setCarryingOn] = useState(false);
  const seenStep = useRef<string | null>(null);
  const seriesId = returning?.series.id;

  useEffect(() => {
    const movedOn = seenStep.current !== null && seenStep.current !== stepId;
    seenStep.current = stepId;
    if (!movedOn || !seriesId || QUIET_STEPS.includes(stepId) || choseFreshStart(seriesId)) return;
    setVisible(true);
  }, [seriesId, stepId]);

  if (!returning || !visible) return null;

  const keepAnswering = () => {
    rememberFreshStart(returning.series.id);
    setVisible(false);
  };

  return (
    <Sheet visible onClose={keepAnswering} bottomPadding={Spacing[4]}>
      <ReaderText accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
        We found your series
      </ReaderText>
      <ReturningSeriesSummary series={returning.series} />
      <View style={styles.actions}>
        <ReturningReaderActions
          freshLabel="Keep answering"
          busy={carryingOn}
          onContinue={() => {
            setCarryingOn(true);
            void returning.carryOn().then(onContinue);
          }}
          onFresh={keepAnswering}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { ...Typography.displayLg, textAlign: 'center', marginTop: Spacing[2], marginBottom: Spacing[6] },
  actions: { marginTop: Spacing[8] },
});
