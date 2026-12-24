/**
 * Everything the end of a reading no longer lays out: both questions, the
 * related passages, the act, the prayer on its own, the companion and Share.
 */
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { ActionRow, actionRowStyles, useChoiceAfterClose } from '@/components/ui/ActionRow';
import { Sheet } from '@/components/ui';
import { Button } from '@/components/ui/Button';
import {
  ArrowRightIcon, BookOpenIcon, ChatCircleIcon, HandsPrayingIcon, PencilLineIcon, SunIcon, UploadSimpleIcon,
} from '@/components/icons';
import { IconSize, IconWeight, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { useActNote } from '@/hooks/useActNote';
import type { DevotionalDay } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { HelpNow } from './HelpNow';

interface MoreFromThisDaySheetProps {
  visible: boolean;
  onClose: () => void;
  day: DevotionalDay;
  devotionalId: string;
  companionLabel: string;
  /** The next day, when it can be read now. */
  nextDay?: { dayNumber: number; title: string } | null;
  /** The last check-in was a hard one, so help stays one tap away. */
  hardDay?: boolean;
  onWrite: () => void;
  onScripture: (reference: string) => void;
  onActOutcome: (outcome: 'done' | 'skipped') => void;
  onPrayer: () => void;
  onCompanion: () => void;
  onShare: () => void;
  onNextDay: (dayNumber: number) => void;
}

export function MoreFromThisDaySheet({
  visible, onClose, day, devotionalId, companionLabel, nextDay, hardDay,
  onWrite, onScripture, onActOutcome, onPrayer, onCompanion, onShare, onNextDay,
}: MoreFromThisDaySheetProps) {
  const { colors } = useTheme();
  const actNote = useActNote(day, devotionalId, day.dayNumber);
  const { handleClosed, choose: chooseAfter } = useChoiceAfterClose(onClose);

  const questions = day.reflectionQuestions?.length ?? 0;
  return (
    <Sheet visible={visible} onClose={handleClosed} bottomPadding={Spacing['6']}>
      {(dismiss) => {
        const choose = (action: () => void) => chooseAfter(dismiss, action);
        return (
          <View testID="more-from-this-day">
            <Text accessibilityRole="header" style={[Typography.sheetTitle, styles.title, { color: colors.text }]}>
              More from this day
            </Text>
            {nextDay ? (
              <ActionRow
                testID="more-next-day"
                Icon={ArrowRightIcon}
                title={`Read Day ${nextDay.dayNumber}`}
                detail={nextDay.title}
                onPress={choose(() => onNextDay(nextDay.dayNumber))}
              />
            ) : null}
            <ActionRow
              testID="more-write"
              Icon={PencilLineIcon}
              title="Write about it"
              detail={questions > 1 ? `The day’s ${questions} questions` : questions === 1 ? 'The day’s question' : 'In your Journal'}
              onPress={choose(onWrite)}
            />
            {day.crossReferences?.map(({ reference }) => (
              <ActionRow
                key={reference}
                testID="more-scripture"
                Icon={BookOpenIcon}
                title={reference}
                detail="Related Scripture"
                onPress={choose(() => onScripture(reference))}
              />
            ))}
            {day.act ? (
              <View testID="more-act" style={[actionRowStyles.row, styles.rowTop, { borderBottomColor: colors.border }]}>
                <SunIcon size={IconSize.lg} color={colors.accent} weight={IconWeight.base} />
                <View style={actionRowStyles.words}>
                  <Text style={[Typography.uiLg, { color: colors.text }]}>Something to do</Text>
                  <Text style={[actionRowStyles.detail, { color: colors.textMuted }]}>{day.act}</Text>
                  {day.actOutcome ? (
                    <Text style={[actionRowStyles.detail, { color: colors.text }]}>{actNote}</Text>
                  ) : day.isRead ? (
                    <View style={styles.outcomes}>
                      <Button variant="soft" shape="pill" label="I did it" onPress={() => onActOutcome('done')} />
                      <Button variant="ghost" quiet label="Not today" onPress={() => onActOutcome('skipped')} />
                    </View>
                  ) : null}
                </View>
              </View>
            ) : null}
            {day.closingPrayer ? (
              <ActionRow
                testID="more-prayer"
                Icon={HandsPrayingIcon}
                title="Stay with this prayer"
                detail="On its own, full screen"
                onPress={choose(onPrayer)}
              />
            ) : null}
            <ActionRow
              testID="more-companion"
              Icon={ChatCircleIcon}
              title={`Talk with ${companionLabel}`}
              detail={`About ${day.scriptureReference}`}
              onPress={choose(onCompanion)}
            />
            <ActionRow testID="more-share" Icon={UploadSimpleIcon} title="Share" detail="A line from this reading" onPress={choose(onShare)} />
            {hardDay ? <HelpNow /> : null}
          </View>
        );
      }}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { marginBottom: Spacing['3'] },
  rowTop: { alignItems: 'flex-start' },
  outcomes: { flexDirection: 'row', alignItems: 'center', gap: Spacing['2'], marginTop: Spacing['3'] },
});
