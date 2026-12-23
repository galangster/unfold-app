import { useEffect, useMemo, useRef, useState } from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Sheet } from '@/components/ui';
import { BookOpenIcon, HighlighterIcon, PencilLineIcon } from '@/components/icons';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconWeight, Stroke } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { HIGHLIGHT_COLOR_LABELS, type DevotionalDay, type Highlight, type JournalEntry } from '@/lib/store';
import { highlightSwatch } from '@/lib/highlight-palette';
import { stripOuterQuotes } from '@/lib/cn';
import { formatRelativeDate } from '@/lib/format-relative-date';
import type { ReaderSection } from '@/components/reading/DevotionalContent';
import { buildReaderContents } from '@/lib/reader-contents';
import type { OneThing } from '@/lib/reading-ending';
import { Button } from '@/components/ui/Button';
import { Typography } from '@/constants/typography';
import { EmptyState } from '@/components/ui/EmptyState';
import { SegmentTabs } from '@/components/ui/SegmentTabs';

type OutlineTab = 'contents' | 'highlights' | 'notes';

const TABS: { id: OutlineTab; label: string }[] = [
  { id: 'contents', label: 'Contents' },
  { id: 'highlights', label: 'Highlights' },
  { id: 'notes', label: 'Notes' },
];

interface ReaderOutlineSheetProps {
  visible: boolean;
  onClose: () => void;
  day: DevotionalDay | undefined;
  /** What the reading ends with (lib/reading-ending). */
  oneThing?: OneThing;
  /** The questions sit on the facing page. */
  reflectionFacing?: boolean;
  /** Sections that have laid out and can be jumped to. */
  availableSections: ReadonlySet<ReaderSection>;
  /** The section on the page when the sheet opened. */
  currentSection?: ReaderSection | null;
  highlights: Highlight[];
  entries: JournalEntry[];
  onJumpToSection: (section: ReaderSection) => void;
  onJumpToHighlight: (highlight: Highlight) => void;
  onOpenEntry: (entry: JournalEntry) => void;
  onWriteReflection: () => void;
}

function entryPreview(entry: JournalEntry): string {
  const text = entry.content?.trim()
    || entry.questionResponses?.find((r) => r.response?.trim())?.response
    || entry.soapResponses?.application
    || '';
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Reader outline behind the book icon: jump to a section, a highlight, or a
 * reflection written for this day.
 */
/** Three tabs share one row, so their labels stop growing before they touch. */

export function ReaderOutlineSheet({
  visible,
  onClose,
  day,
  oneThing,
  reflectionFacing,
  availableSections,
  currentSection,
  highlights,
  entries,
  onJumpToSection,
  onJumpToHighlight,
  onOpenEntry,
  onWriteReflection,
}: ReaderOutlineSheetProps) {
  const { colors } = useTheme();
  const [tab, setTab] = useState<OutlineTab>('contents');

  // Open on Highlights when the reading has any (what the sheet exists to
  // surface), else Contents. Only on open: a count change while the sheet is
  // up must not move the reader's tab.
  const highlightCountRef = useRef(highlights.length);
  highlightCountRef.current = highlights.length;
  useEffect(() => {
    if (visible) setTab(highlightCountRef.current > 0 ? 'highlights' : 'contents');
  }, [visible]);

  const contents = useMemo(() => (day ? buildReaderContents(day, oneThing, reflectionFacing) : []), [day, oneThing, reflectionFacing]);
  const sortedHighlights = useMemo(
    () => [...highlights].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()),
    [highlights],
  );
  const sortedEntries = useMemo(
    () => [...entries].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    [entries],
  );

  const counts: Record<OutlineTab, number> = {
    contents: contents.length,
    highlights: sortedHighlights.length,
    notes: sortedEntries.length,
  };

  return (
    <Sheet visible={visible} onClose={onClose} bottomPadding={Spacing['6']}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{day?.title ?? 'This reading'}</Text>
      {day?.scriptureReference ? (
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>{day.scriptureReference}</Text>
      ) : null}

      <SegmentTabs tabs={TABS.map((item) => ({ ...item, count: counts[item.id] }))} value={tab} onChange={setTab} inset={false} style={styles.tabs} />

      {tab === 'contents' &&
        contents.map((row) => {
          const ready = availableSections.has(row.section);
          const current = ready && row.section === currentSection;
          return (
            <TouchableOpacity
              key={row.section}
              activeOpacity={PressOpacity.default}
              disabled={!ready}
              onPress={() => onJumpToSection(row.section)}
              style={[styles.row, { borderBottomColor: colors.border}]}
              accessibilityRole="button"
              accessibilityLabel={[row.label, row.detail, current && 'You are here'].filter(Boolean).join(', ')}
              accessibilityState={{ selected: current, disabled: !ready }}
              accessibilityHint={ready ? 'Scrolls the reading to this section' : 'This section has not loaded yet'}
            >
              <View style={styles.contentsLabel}>
                <Text style={[styles.rowLabel, { color: ready ? colors.text : colors.textMuted, flexShrink: 1 }]}>{row.label}</Text>
                {current ? <Text style={[styles.here, { color: colors.accent }]}>You are here</Text> : null}
              </View>
              {row.detail ? (
                <Text style={[styles.rowDetail, { color: colors.textMuted }]} numberOfLines={1}>
                  {row.detail}
                </Text>
              ) : null}
            </TouchableOpacity>
          );
        })}

      {tab === 'highlights' &&
        (sortedHighlights.length === 0 ? (
          <EmptyState
            compact
            icon={HighlighterIcon}
            title="No highlights in this reading yet."
            message="Select a line you want to keep and choose Highlight."
            style={styles.empty}
          />
        ) : (
          sortedHighlights.map((h) => {
            const ink = highlightSwatch(h.color);
            return (
              <TouchableOpacity
                key={h.id}
                activeOpacity={PressOpacity.default}
                onPress={() => onJumpToHighlight(h)}
                style={[styles.row, { borderBottomColor: colors.border }]}
                accessibilityRole="button"
                accessibilityLabel={`${HIGHLIGHT_COLOR_LABELS[h.color ?? 'yellow']} highlight: ${h.highlightedText}`}
                accessibilityHint="Scrolls the reading to this highlight"
              >
                <View style={styles.highlightRow}>
                  <View style={[styles.dot, { backgroundColor: ink }]} />
                  <Text style={[styles.highlightText, { color: colors.text }]} numberOfLines={3}>
                    {stripOuterQuotes(h.highlightedText)}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })
        ))}

      {tab === 'notes' && (
        <>
          {sortedEntries.length === 0 ? (
            <EmptyState
              compact
              icon={PencilLineIcon}
              title="No reflections for this day yet."
              message="Your journal entries for this reading will gather here."
              style={styles.empty}
            />
          ) : (
            sortedEntries.map((entry) => {
              const preview = entryPreview(entry);
              return (
                <TouchableOpacity
                  key={entry.id}
                  activeOpacity={PressOpacity.default}
                  onPress={() => onOpenEntry(entry)}
                  style={[styles.row, { borderBottomColor: colors.border }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Reflection from ${formatRelativeDate(entry.updatedAt)}: ${preview || 'no text'}`}
                >
                  <Text style={[styles.rowDetail, { color: colors.textMuted, marginBottom: Spacing[1] }]}>
                    {formatRelativeDate(entry.updatedAt)}
                  </Text>
                  <Text style={[styles.rowLabel, { color: colors.text }]} numberOfLines={3}>
                    {preview || 'Untitled reflection'}
                  </Text>
                </TouchableOpacity>
              );
            })
          )}
          <Button
            size="lg"
            haptic={false}
            icon={<BookOpenIcon weight={IconWeight.firm} />}
            label="Write a reflection"
            accessibilityHint="Opens the journal for this reading"
            onPress={onWriteReflection}
            style={styles.cta}
          />
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { ...Typography.sheetTitle },
  subtitle: { fontFamily: FontFamily.ui, fontSize: FontSize.sm, marginTop: Spacing['0.5'] },
  tabs: { marginTop: Spacing['4'], marginBottom: Spacing['2'] },
  row: { paddingVertical: Spacing['3'], borderBottomWidth: Stroke.hair },
  contentsLabel: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: Spacing['3'] },
  here: { fontFamily: FontFamily.uiMedium, fontSize: FontSize.xs },
  rowLabel: { fontFamily: FontFamily.uiMedium, fontSize: FontSize.base, lineHeight: Leading[22] },
  rowDetail: { fontFamily: FontFamily.ui, fontSize: FontSize.xs, marginTop: Spacing['0.5'] },
  highlightRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing['3'] },
  dot: { width: 10, height: 10, borderRadius: Radius.full, marginTop: Spacing[2] },
  highlightText: { flex: 1, fontFamily: FontFamily.body, fontSize: FontSize.base, lineHeight: Leading[24] },
  cta: { marginTop: Spacing[4] },
  empty: { paddingVertical: Spacing['8'] },
});
