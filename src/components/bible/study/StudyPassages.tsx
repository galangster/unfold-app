import { useMemo } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { EmptyState } from '@/components/ui/EmptyState';
import { VerseRow } from '@/components/bible/VerseRow';
import { AppText as Text } from '@/components/ui/AppText';
import { LinkIcon } from '@/components/icons';
import { Page, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { passageKey, usePassageWords, useVerseStudy } from '@/hooks/useBibleStudy';
import type { BibleTranslation } from '@/lib/bible-db';
import { passageReference, versePlace, type PassageSpan, type VerseId } from '@/lib/bible-study';
import { useTheme } from '@/lib/theme';
import { StudyFailed } from './StudyFailed';


type Row = { key: string; heading: string } | { key: string; passage: PassageSpan };

/** Passages that say more about the chosen verses, the closest first. */
export function StudyPassages({ ids, translation, bottom, onOpen }: {
  ids: VerseId[];
  translation: BibleTranslation;
  bottom: number;
  onOpen: (id: VerseId) => void;
}) {
  const { colors } = useTheme();
  const { data, isError, refetch } = useVerseStudy(ids);
  const passages = useMemo(() => (data ?? []).flatMap((verse) => verse.passages), [data]);
  const words = usePassageWords(passages, translation);
  const rows = useMemo<Row[]>(() => (data ?? []).filter((verse) => verse.passages.length > 0).flatMap((verse) => [
    // One verse needs no heading: the sheet is named after it.
    ...(ids.length > 1 ? [{ key: `${verse.id}`, heading: `Verse ${versePlace(verse.id).verse}` }] : []),
    ...verse.passages.map((passage) => ({ key: `${verse.id}:${passageKey(passage)}`, passage })),
  ]), [data, ids.length]);

  if (isError || words.isError) return <StudyFailed onRetry={() => { void (isError ? refetch() : words.refetch()); }} />;
  if (data && rows.length === 0) {
    return <EmptyState icon={LinkIcon} title="No linked passages" message={ids.length > 1 ? 'Nothing is linked to these verses yet.' : 'Nothing is linked to this verse yet.'} />;
  }
  return (
    <FlatList
      data={rows}
      keyExtractor={(row) => row.key}
      contentContainerStyle={{ paddingBottom: bottom }}
      testID="bible-study-passages"
      renderItem={({ item }) => ('heading' in item ? (
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={[styles.headingText, { color: colors.textMuted }]}>{item.heading}</Text>
        </View>
      ) : (
        <VerseRow
          reference={passageReference(item.passage)}
          text={words.data?.get(passageKey(item.passage)) ?? ''}
          onPress={() => onOpen(item.passage.start)}
        />
      ))}
    />
  );
}

const styles = StyleSheet.create({
  heading: { paddingHorizontal: Page.gutter, paddingTop: Spacing['6'], paddingBottom: Spacing['1'] },
  headingText: { ...Type.line.strong.sm },
});
