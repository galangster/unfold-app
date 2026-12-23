import { TouchableOpacity, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { FontFamily, FontSize } from '@/constants/fonts';
import { Typography } from '@/constants/typography';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { CaretRightIcon, CheckIcon } from '@/components/icons';
import type { ColorTheme } from '@/constants/colors';
import type { Devotional } from '@/lib/store';
import {
  canOpenDevotionalDay,
  getDayMenuPresentation,
  getTodayReaderDayNumber,
  type DayMenuPresentation,
} from '@/lib/devotional-day-access';
import { getServerOwnedSeriesTotalDays } from '@/lib/devotional-series-boundary';
import { selectRenderableDevotionalDay } from '@/lib/devotional-canonical-days';
import { listDaysInOrder } from '@/lib/book-of-seasons';

function dayStatusLabel({ isRead, ready, canOpen, presentation }: {
  isRead: boolean;
  ready: boolean;
  canOpen: boolean;
  presentation: DayMenuPresentation;
}): string {
  if (presentation.kind === 'not-prepared' || presentation.kind === 'restore') return presentation.title;
  if (!ready && canOpen) return 'Being prepared';
  if (isRead) return 'Read';
  if (canOpen) return 'Ready to read';
  return presentation.unlockLabel ?? 'Still to come';
}

/** Older series have no acts. Keep their existing readings within reach. */
export function BookDayList({ devotional, seriesPaused, now, colors, onOpenDay, exceptDay }: {
  devotional: Devotional;
  seriesPaused: boolean;
  now: Date;
  colors: ColorTheme;
  onOpenDay: (dayNumber: number) => void;
  /** The day already shown in full above the list, so it isn't listed a second time. */
  exceptDay?: number;
}) {
  const totalDays = getServerOwnedSeriesTotalDays(devotional);
  const dayNumbers = [...new Set(listDaysInOrder(devotional.days)
    .filter((day) => Number.isInteger(day.dayNumber) && day.dayNumber >= 1 && day.dayNumber <= totalDays)
    .map((day) => day.dayNumber))].filter((dayNumber) => dayNumber !== exceptDay);
  if (dayNumbers.length === 0) return null;
  const todayNumber = getTodayReaderDayNumber(devotional, now);

  return (
    <View testID="book-day-list">
      {exceptDay == null ? null : <Text accessibilityRole="header" style={[styles.heading, { color: colors.textMuted }]}>Other days</Text>}
      {dayNumbers.map((dayNumber) => {
        const isRead = devotional.days.some((day) => day.dayNumber === dayNumber && day.isRead);
        const ready = selectRenderableDevotionalDay(devotional, dayNumber).status === 'ready';
        const isToday = dayNumber === todayNumber;
        const canOpen = canOpenDevotionalDay(devotional, dayNumber, now) || isToday;
        const presentation = getDayMenuPresentation(devotional, dayNumber, now, seriesPaused);
        const title = ready ? presentation.title : `Day ${dayNumber}`;
        const status = dayStatusLabel({ isRead, ready, canOpen, presentation });
        // Where the reader is: heavier as well as gold, so it doesn't rest on color.
        const isNext = isToday && !isRead;
        return (
          <TouchableOpacity
            key={dayNumber}
            testID={`book-day-${dayNumber}`}
            accessibilityRole="button"
            accessibilityState={isNext ? { disabled: !canOpen, selected: true } : { disabled: !canOpen }}
            accessibilityLabel={`Day ${dayNumber}, ${title}, ${status}`}
            disabled={!canOpen}
            onPress={() => { if (canOpen) onOpenDay(dayNumber); }}
            activeOpacity={PressOpacity.default}
            style={[styles.row, { borderBottomColor: colors.border }]}
          >
            <Text style={[styles.number, isNext && styles.next, { color: isNext ? colors.accent : colors.textMuted }]}>{String(dayNumber).padStart(2, '0')}</Text>
            <View style={styles.copy}>
              <Text style={[styles.title, isNext && styles.next, { color: colors.text }]}>{title}</Text>
              {/* The check already says a read day is read; VoiceOver still hears it. */}
              {status === 'Read' ? null : <Text style={[styles.status, isNext && styles.next, { color: isNext ? colors.accent : colors.textMuted }]}>{status}</Text>}
            </View>
            {isRead ? <CheckIcon size={IconSize.lg} color={colors.accent} /> : canOpen ? <CaretRightIcon size={IconSize.md} color={isNext ? colors.accent : colors.textMuted} /> : null}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing['3'], minHeight: 60, paddingVertical: Spacing['4'], borderBottomWidth: StyleSheet.hairlineWidth },
  // Set apart from "Start a new series" above it, which it doesn't belong to.
  heading: { ...Typography.cardMeta, marginTop: Spacing['8'], marginBottom: Spacing['1'] },
  number: { fontFamily: FontFamily.ui, fontSize: FontSize.sm, minWidth: 24, fontVariant: ['tabular-nums'] },
  copy: { flex: 1, minWidth: 0 },
  title: { fontFamily: FontFamily.ui, fontSize: FontSize.base },
  next: { fontFamily: FontFamily.uiSemiBold },
  status: { fontFamily: FontFamily.ui, fontSize: FontSize.sm, marginTop: Spacing['1'] },
});
