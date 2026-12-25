/**
 * Recently Deleted (WR-15) — soft-kept notes, restorable for DAYS_KEPT days.
 * Restore reuses the WR-04 un-tombstone path so the note also returns
 * server-side; entries purge automatically on launch after that.
 */
import { Arrive } from '@/lib/arrive';
import { useMemo } from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Button } from '@/components/ui/Button';
import { AppText as Text } from '@/components/ui/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PAGE_FRAME } from '@/lib/adaptive-layout';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { EmptyState } from '@/components/ui/EmptyState';
import { TrashIcon } from '@/components/icons';
import { Type, Typography } from '@/constants/typography';
import { Reach, Spacing, Size, Stroke, Page } from '@/constants/spacing';
import { stagger } from '@/constants/animations';
import { useTheme } from '@/lib/theme';
import { useFloatingPlace } from '@/hooks/useFloatingPlace';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { useUnfoldStore } from '@/lib/store';
import { noteHeading } from '@/lib/note-html';
import { DAYS_KEPT } from '@/lib/note-merge';
import { buildJournalMonthMarkers, formatJournalDay, sortJournalItemsByDateDescending } from '@/lib/journal-month-groups';
import { Touch } from '@/lib/haptics';

export default function RecentlyDeletedScreen() {
  const guardedBack = useGuardedBack();
  const { bottom } = useFloatingPlace();
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const deletedNotes = useUnfoldStore((s) => s.deletedNotes);
  const restoreNote = useUnfoldStore((s) => s.restoreNote);
  const orderedDeletedNotes = useMemo(
    () => sortJournalItemsByDateDescending(deletedNotes, ({ deletedAt }) => deletedAt),
    [deletedNotes],
  );
  const monthMarkers = useMemo(
    () => buildJournalMonthMarkers(orderedDeletedNotes, ({ deletedAt }) => deletedAt, 'note'),
    [orderedDeletedNotes],
  );

  const handleRestore = (id: string) => {
    Touch.success();
    restoreNote(id);
    if (useUnfoldStore.getState().deletedNotes.length === 0) {
      guardedBack();
    }
  };

  const daysLeft = (deletedAt: string): number => {
    const elapsed = Date.now() - new Date(deletedAt).getTime();
    return Math.max(0, DAYS_KEPT - Math.floor(elapsed / (24 * 60 * 60 * 1000)));
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
        <ScreenHeader
          title="Recently deleted"
          backLabel="Back"
          onBack={() => {
            Touch.tap();
            guardedBack();
          }}
        />

        <ScrollView
          style={styles.screen}
          contentContainerStyle={[PAGE_FRAME, styles.content, { paddingBottom: bottom + Spacing['4'] }]}
          showsVerticalScrollIndicator={false}
        >
          <Text style={[styles.retention, { color: colors.textMuted }]}>
            {`Notes, and pages from a deleted series, stay here for ${DAYS_KEPT} days, then are removed from this device.`}
          </Text>

          {orderedDeletedNotes.length === 0 ? (
            <EmptyState
              icon={TrashIcon}
              title="Nothing here"
              style={styles.empty}
            />
          ) : (
            orderedDeletedNotes.map(({ note, deletedAt }, index) => {
              const { title, preview } = noteHeading(note);
              const remaining = daysLeft(deletedAt);
              const marker = monthMarkers[index];
              return (
                <Animated.View
                  key={note.id}
                  entering={reducedMotion ? undefined : Arrive.rise(stagger(index))}
                >
                  {marker ? (
                    <View style={styles.monthHeader} accessibilityRole="header">
                      <Text accessibilityRole="header" style={[styles.monthTitle, { color: colors.text }]}>{marker.label}</Text>
                      <Text style={[styles.monthCount, { color: colors.textMuted }]}>{marker.countLabel}</Text>
                    </View>
                  ) : null}
                  <View style={[styles.noteRow, { borderBottomColor: colors.border }]}>
                    <View style={styles.dateColumn}>
                      <Text style={[styles.day, { color: colors.text }]}>{formatJournalDay(deletedAt)}</Text>
                    </View>
                    <View style={styles.noteContent}>
                      <Text numberOfLines={2} style={[styles.noteTitle, { color: colors.text }]}>{title}</Text>
                      {preview ? <Text numberOfLines={2} style={[styles.preview, { color: colors.textMuted }]}>{preview}</Text> : null}
                      <Text style={[styles.expiry, { color: colors.textMuted }]}>{remaining === 0 ? 'Last day' : remaining === 1 ? '1 day left' : `${remaining} days left`}</Text>
                    </View>
                    <Button
                      variant="soft"
                      size="sm"
                      hitSlop={Reach.tight}
                      label="Restore"
                      haptic={false}
                      onPress={() => handleRestore(note.id)}
                      accessibilityLabel={`Restore ${title}`}
                    />
                  </View>
                </Animated.View>
              );
            })
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Page.gutter },
  retention: { ...Type.read.text.sm, marginTop: Spacing['2'], marginBottom: Spacing['3'] },
  empty: { paddingTop: Spacing['12'] },
  monthHeader: { minHeight: Size.large, paddingTop: Spacing['5'], paddingBottom: Spacing['2'], flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  monthTitle: { flex: 1, ...Type.block.title.xl },
  monthCount: { ...Typography.cardMeta },
  noteRow: { minHeight: 122, paddingVertical: Spacing['4'], borderBottomWidth: Stroke.hair, flexDirection: 'row', alignItems: 'flex-start', gap: Spacing['3'] },
  dateColumn: { minWidth: 34, alignItems: 'center' },
  day: { ...Type.block.title['2xl'] },
  noteContent: { flex: 1, minWidth: 0 },
  noteTitle: { ...Type.block.title.lg, marginBottom: Spacing['1'] },
  preview: { ...Type.block.text.sm, marginBottom: Spacing['1.5'] },
  expiry: { ...Type.read.text.xs },
});
