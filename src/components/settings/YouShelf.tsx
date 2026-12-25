import { useMemo, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { SeriesPicture } from '@/components/light/SeriesPicture';
import { AppText as Text } from '@/components/ui/AppText';
import { GesturePressFade } from '@/components/ui/GesturePressFade';
import { Page, Size, Spacing } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { Touch } from '@/lib/haptics';
import { isJournalLocked, useJournalLock } from '@/lib/journal-lock';
import { librarySeries } from '@/lib/library-sky';
import { buildSavedEntries } from '@/lib/saved-items';
import { savedHref } from '@/lib/saved-link';
import { useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { getSettingsCardStyle } from './SettingsSectionHeader';

const PICTURE = Size.action * 2;

function Tile({ label, note, spoken, stacked, onPress, children }: { label: string; note: string; /** What its window shows, for a screen reader. */ spoken?: string | null; stacked: boolean; onPress: () => void; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={stacked ? null : styles.half}>
      <GesturePressFade
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: spoken ? `${note}. ${spoken}` : note }}
        onPress={() => {
          Touch.tap();
          onPress();
        }}
        containerStyle={styles.fills}
        style={[getSettingsCardStyle(colors), styles.tile]}
      >
        <View style={styles.window}>{children}</View>
        <View>
          <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
          <Text style={[styles.note, { color: colors.textMuted }]}>{note}</Text>
        </View>
      </GesturePressFade>
    </View>
  );
}

/** What the reader has made here, side by side: the series they have read, and the words they kept. */
export function YouShelf() {
  const router = useRouter();
  const { colors } = useTheme();
  const stacked = useWindowDimensions().fontScale > TextCap.body;
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const currentId = useUnfoldStore((s) => s.currentDevotionalId);
  const highlights = useUnfoldStore((s) => s.highlights);
  const bibleHighlights = useUnfoldStore((s) => s.bibleHighlights);
  const bookmarks = useUnfoldStore((s) => s.bookmarks);
  // Saved is in the Journal, so its words stay behind the Journal's lock.
  const locked = useJournalLock(isJournalLocked);

  const days = devotionals.reduce((sum, series) => sum + series.days.filter((day) => day.isRead).length, 0);
  const newest = useMemo(() => {
    const series = devotionals.find(({ id }) => id === currentId) ?? [...devotionals].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    return series && librarySeries(series, currentId);
  }, [currentId, devotionals]);
  const saved = useMemo(() => buildSavedEntries(highlights, bibleHighlights, bookmarks, devotionals), [bibleHighlights, bookmarks, devotionals, highlights]);
  const last = saved[0];
  const words = last && !locked ? (last.kind === 'bookmark' ? last.quote || last.label : last.text) : null;

  const shownWords = words ?? (last ? 'Locked with your journal' : null);

  return (
    <View style={[styles.shelf, stacked ? null : styles.row]}>
      <Tile
        label="Your library"
        note={devotionals.length === 0 ? 'No series yet' : `${devotionals.length} series${days > 0 ? ` · ${days} ${days === 1 ? 'day' : 'days'}` : ''}`}
        stacked={stacked}
        onPress={() => router.push('/(tabs)/(you)/past-devotionals')}
      >
        {newest ? (
          <View style={styles.picture}>
            <SeriesPicture figure={newest.figure} width={PICTURE} kept={newest.kept} next={newest.current ? newest.kept.indexOf(false) : undefined} />
          </View>
        ) : (
          <Text style={[styles.words, { color: colors.textMuted }]}>The days you read draw a picture here</Text>
        )}
      </Tile>
      <Tile label="Saved" spoken={shownWords} note={saved.length === 0 ? 'Nothing yet' : `${saved.length} saved`} stacked={stacked} onPress={() => router.push(savedHref())}>
        <Text numberOfLines={3} style={[styles.words, { color: words ? colors.text : colors.textMuted }]}>
          {shownWords ?? 'Words you keep stay here'}
        </Text>
      </Tile>
    </View>
  );
}

const styles = StyleSheet.create({
  shelf: { paddingHorizontal: Page.gutter, marginBottom: Spacing['6'], gap: Spacing['3'] },
  row: { flexDirection: 'row' },
  half: { flex: 1 },
  // Both tiles are as tall as the taller one.
  fills: { flexGrow: 1 },
  tile: { flexGrow: 1, minHeight: Size.large * 3, gap: Spacing['3'], padding: Spacing['4'], marginBottom: 0, overflow: 'hidden' },
  window: { flexGrow: 1, justifyContent: 'center' },
  picture: { alignItems: 'center' },
  words: { ...Type.block.title.subhead },
  label: { ...Type.line.text.subhead },
  note: { ...Type.block.text.footnote },
});
