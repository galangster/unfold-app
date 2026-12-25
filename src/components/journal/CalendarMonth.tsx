import { memo, useEffect, useMemo, useRef } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { CaretLeftIcon, CaretRightIcon } from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { PressScale } from '@/components/ui/PressScale';
import { alpha } from '@/components/ui/utils/alpha';
import { Radius } from '@/constants/radius';
import { IconSize, IconWeight, PressOpacity, Size, Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { TextCap, Type, Typography } from '@/constants/typography';
import { englishDate } from '@/lib/english-date';
import { dayKey, monthKey, monthWeeks, type WrittenCalendar } from '@/lib/journal-calendar';
import { formatJournalCount } from '@/lib/journal-month-groups';
import { useTheme } from '@/lib/theme';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const longDay = (date: Date) => englishDate(date, { weekday: 'long', month: 'long', day: 'numeric' });

type DayProps = { date: Date; pages: number; isToday: boolean; isChosen: boolean; onChoose: (date: Date) => void };

const Day = memo(function Day({ date, pages, isToday, isChosen, onChoose }: DayProps) {
  const { colors } = useTheme();
  return (
    <PressFade
      onPress={() => onChoose(date)}
      accessibilityRole="button"
      accessibilityState={{ selected: isChosen }}
      accessibilityLabel={[isToday ? 'Today' : null, longDay(date), pages > 0 ? formatJournalCount(pages, 'page') : null].filter(Boolean).join(', ')}
      style={styles.cell}
    >
      <View
        style={[
          styles.mark,
          pages > 0 && { backgroundColor: alpha(colors.accent, Tint.bold) },
          isChosen && { borderColor: colors.accent },
        ]}
      >
        <Text
          maxFontSizeMultiplier={TextCap.label}
          style={[styles.number, { color: colors.text }]}
        >
          {date.getDate()}
        </Text>
        {isToday ? <View style={[styles.today, { backgroundColor: pages > 0 ? colors.text : colors.accent }]} /> : null}
      </View>
    </PressFade>
  );
});

type CalendarMonthProps = {
  month: Date;
  calendar: WrittenCalendar;
  now: Date;
  chosen: Date | null;
  onChoose: (date: Date) => void;
  /** Undefined at either end of the journal. */
  onEarlier?: () => void;
  onLater?: () => void;
};

/** One month. The days with writing are lit, and nothing is said about the others. */
export function CalendarMonth({ month, calendar, now, chosen, onChoose, onEarlier, onLater }: CalendarMonthProps) {
  const { colors } = useTheme();
  const weeks = useMemo(() => monthWeeks(month), [month]);
  const today = dayKey(now);
  const chosenKey = chosen ? dayKey(chosen) : null;
  const name = englishDate(month, { month: 'long', year: 'numeric' });
  // iOS has no live region.
  const heard = useRef(name);
  useEffect(() => {
    if (heard.current === name) return;
    heard.current = name;
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(name);
  }, [name]);
  const turns = [
    { Icon: CaretLeftIcon, label: 'Earlier month', onPress: onEarlier },
    { Icon: CaretRightIcon, label: 'Later month', onPress: onLater },
  ];
  return (
    <View>
      <View style={styles.header}>
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[styles.name, { color: colors.text }]}>{name}</Text>
        {turns.map(({ Icon, label, onPress }) => (
          <PressScale
            key={label}
            onPress={onPress}
            disabled={!onPress}
            activeOpacity={PressOpacity.default}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled: !onPress }}
            style={styles.turn}
          >
            <Icon size={IconSize.xl} color={onPress ? colors.text : colors.textHint} weight={IconWeight.base} />
          </PressScale>
        ))}
      </View>
      <View style={styles.week} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {WEEKDAYS.map((weekday) => (
          <Text key={weekday} maxFontSizeMultiplier={TextCap.label} style={[styles.weekday, { color: colors.textMuted }]}>{weekday[0]}</Text>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={`${monthKey(month)}-${week.find(Boolean)?.getDate()}`} style={styles.week}>
          {week.map((date, weekday) => {
            const key = date ? dayKey(date) : null;
            if (!date || !key) return <View key={WEEKDAYS[weekday]} style={styles.cell} />;
            const pages = calendar.get(key)?.length ?? 0;
            // A day still to come has nothing to open.
            if (key > today && pages === 0) {
              return (
                <View key={WEEKDAYS[weekday]} style={styles.cell} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <View style={styles.mark}>
                    <Text maxFontSizeMultiplier={TextCap.label} style={[styles.number, { color: colors.textMuted }]}>{date.getDate()}</Text>
                  </View>
                </View>
              );
            }
            return (
              <Day key={WEEKDAYS[weekday]} date={date} pages={pages} isToday={key === today} isChosen={key === chosenKey} onChoose={onChoose} />
            );
          })}
        </View>
      ))}
    </View>
  );
}

const MARK = Spacing['10'];

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', minHeight: Size.touch, marginBottom: Spacing['2'] },
  name: { flex: 1, ...Type.block.title['2xl'] },
  turn: { width: Size.touch, height: Size.touch, alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', ...Typography.cardMeta, marginBottom: Spacing['1'] },
  cell: { flex: 1, minHeight: Size.touch, alignItems: 'center', justifyContent: 'center' },
  mark: { width: MARK, height: MARK, borderRadius: Radius.full, borderWidth: Stroke.strong, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  number: { ...Type.line.text.base },
  today: { position: 'absolute', bottom: Spacing['1'], width: Spacing['1'], height: Spacing['1'], borderRadius: Radius.full },
});
