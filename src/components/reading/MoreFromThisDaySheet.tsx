/**
 * Everything the end of a reading no longer lays out: both questions, the
 * related passages, the act, the prayer on its own, the companion and Share.
 */
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { CrisisResourcesCard } from '@/components/journal/CrisisResourcesCard';
import { AppText as Text } from '@/components/ui/AppText';
import { Sheet } from '@/components/ui';
import { Button } from '@/components/ui/Button';
import {
  ArrowRightIcon, BookOpenIcon, ChatCircleIcon, HandsPrayingIcon, PencilLineIcon, SunIcon, UploadSimpleIcon,
} from '@/components/icons';
import { Duration } from '@/constants/animations';
import { IconSize, PressOpacity, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { useActNote } from '@/hooks/useActNote';
import type { DevotionalDay } from '@/lib/store';
import { useTheme } from '@/lib/theme';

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

type RowIcon = ComponentType<{ size?: number; color?: string; weight?: 'light' }>;

function Row({ Icon, title, detail, onPress, testID }: {
  Icon: RowIcon; title: string; detail?: string; onPress: () => void; testID: string;
}) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      testID={testID}
      activeOpacity={PressOpacity.default}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, detail].filter(Boolean).join('. ')}
      style={[styles.row, { borderBottomColor: colors.border }]}
    >
      <Icon size={IconSize.lg} color={colors.accent} weight="light" />
      <View style={styles.words}>
        <Text style={[Typography.uiLg, { color: colors.text }]}>{title}</Text>
        {detail ? <Text style={[styles.detail, { color: colors.textMuted }]}>{detail}</Text> : null}
      </View>
    </TouchableOpacity>
  );
}

export function MoreFromThisDaySheet({
  visible, onClose, day, devotionalId, companionLabel, nextDay, hardDay,
  onWrite, onScripture, onActOutcome, onPrayer, onCompanion, onShare, onNextDay,
}: MoreFromThisDaySheetProps) {
  const { colors } = useTheme();
  const actNote = useActNote(day, devotionalId, day.dayNumber);
  const [showHelp, setShowHelp] = useState(false);
  const pending = useRef<(() => void) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  // iOS drops a sheet or screen opened while this one is still leaving, so the
  // choice waits until the sheet is gone.
  const handleClosed = useCallback(() => {
    onClose();
    setShowHelp(false);
    const action = pending.current;
    pending.current = null;
    if (action) timer.current = setTimeout(action, Duration.fast);
  }, [onClose]);

  const questions = day.reflectionQuestions?.length ?? 0;
  return (
    <Sheet visible={visible} onClose={handleClosed} bottomPadding={Spacing['6']}>
      {(dismiss) => {
        const choose = (action: () => void) => () => {
          if (pending.current) return;
          pending.current = action;
          dismiss();
        };
        return (
          <View testID="more-from-this-day">
            <Text accessibilityRole="header" style={[Typography.sheetTitle, styles.title, { color: colors.text }]}>
              More from this day
            </Text>
            {nextDay ? (
              <Row
                testID="more-next-day"
                Icon={ArrowRightIcon}
                title={`Read Day ${nextDay.dayNumber}`}
                detail={nextDay.title}
                onPress={choose(() => onNextDay(nextDay.dayNumber))}
              />
            ) : null}
            <Row
              testID="more-write"
              Icon={PencilLineIcon}
              title="Write about it"
              detail={questions > 1 ? `The day’s ${questions} questions` : questions === 1 ? 'The day’s question' : 'In your Journal'}
              onPress={choose(onWrite)}
            />
            {day.crossReferences?.map(({ reference }) => (
              <Row
                key={reference}
                testID="more-scripture"
                Icon={BookOpenIcon}
                title={reference}
                detail="Related Scripture"
                onPress={choose(() => onScripture(reference))}
              />
            ))}
            {day.act ? (
              <View testID="more-act" style={[styles.row, styles.rowTop, { borderBottomColor: colors.border }]}>
                <SunIcon size={IconSize.lg} color={colors.accent} weight="light" />
                <View style={styles.words}>
                  <Text style={[Typography.uiLg, { color: colors.text }]}>Something to do</Text>
                  <Text style={[styles.detail, { color: colors.textMuted }]}>{day.act}</Text>
                  {day.actOutcome ? (
                    <Text style={[styles.detail, { color: colors.text }]}>{actNote}</Text>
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
              <Row
                testID="more-prayer"
                Icon={HandsPrayingIcon}
                title="Stay with this prayer"
                detail="On its own, full screen"
                onPress={choose(onPrayer)}
              />
            ) : null}
            <Row
              testID="more-companion"
              Icon={ChatCircleIcon}
              title={`Talk with ${companionLabel}`}
              detail={`About ${day.scriptureReference}`}
              onPress={choose(onCompanion)}
            />
            <Row testID="more-share" Icon={UploadSimpleIcon} title="Share" detail="A line from this reading" onPress={choose(onShare)} />
            {hardDay && !showHelp ? (
              <Button
                variant="ghost"
                quiet
                label="I need help right now"
                accessibilityHint="Shows crisis lines you can call or text"
                onPress={() => setShowHelp(true)}
                style={styles.help}
              />
            ) : null}
            {hardDay && showHelp ? <CrisisResourcesCard crisis={{ selfHarm: true, abuse: false, assault: false }} /> : null}
          </View>
        );
      }}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { marginBottom: Spacing['3'] },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['4'],
    paddingVertical: Spacing['3'],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowTop: { alignItems: 'flex-start' },
  words: { flex: 1 },
  detail: { ...Typography.uiMd, marginTop: Spacing['0.5'] },
  help: { alignSelf: 'flex-start', marginTop: Spacing['3'], marginLeft: -Spacing['4'] },
  outcomes: { flexDirection: 'row', alignItems: 'center', gap: Spacing['2'], marginTop: Spacing['3'] },
});
