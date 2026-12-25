import { useCallback, useRef } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DownloadBibleSheet } from '@/components/bible/DownloadBibleSheet';
import { SearchPrompt } from '@/components/bible/search/SearchPrompt';
import { SearchResults, submitSearch } from '@/components/bible/search/SearchResults';
import { MagnifyingGlassIcon } from '@/components/icons';
import { Input } from '@/components/ui/Input';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Spacing } from '@/constants/spacing';
import { useBibleDb } from '@/hooks/useBibleDb';
import { useBibleSearch } from '@/hooks/useBibleSearch';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { PAGE_FRAME } from '@/lib/adaptive-layout';
import { useAmbientPlayerScrollPadding } from '@/lib/ambient-sound-chrome';
import type { BibleBookInfo } from '@/lib/bible-constants';
import type { BibleTranslation } from '@/lib/bible-db';
import { Touch } from '@/lib/haptics';
import { useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';

/** Bible search as a page of its own. The companion opens it with words to look for. */
export default function BibleSearchScreen() {
  const { q } = useLocalSearchParams<{ q?: string }>();
  // Opened again with other words, it starts over with those.
  return <BibleSearchPage key={q} opensWith={q} />;
}

function BibleSearchPage({ opensWith }: { opensWith?: string }) {
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const guardedBack = useGuardedBack();
  const inputRef = useRef<TextInput>(null);
  const translation = useUnfoldStore((state) => state.bibleReaderSettings.translation) as BibleTranslation;
  const { isReady, isDownloading, progress, download, error } = useBibleDb();
  const search = useBibleSearch({ translation, opensWith, databaseReady: isReady });
  const bottom = useAmbientPlayerScrollPadding(Spacing['24']);

  const open = useCallback((bookId: number, chapter: number, verse = 1) => {
    router.push(`/(tabs)/(bible)/reader?bookId=${bookId}&chapter=${chapter}&verse=${verse}&fromSearch=true`);
  }, [router]);

  const openBook = useCallback((book: BibleBookInfo) => {
    Touch.tap();
    open(book.id, 1);
  }, [open]);

  if (!isReady) {
    return (
      <SafeAreaView style={[styles.page, { backgroundColor: colors.background }]}>
        <ScreenHeader onBack={guardedBack} />
        <DownloadBibleSheet
          visible
          onComplete={() => {}}
          colors={colors}
          isDark={isDark}
          progress={progress}
          isDownloading={isDownloading}
          error={error}
          onDownload={download}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.page, { backgroundColor: colors.background }]}>
      <ScreenHeader onBack={guardedBack}>
        <Input
          ref={inputRef}
          value={search.query}
          onChangeText={search.setQuery}
          onSubmitEditing={() => submitSearch(search, open)}
          placeholder="Search"
          autoFocus={!opensWith}
          returnKeyType="search"
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Search the Bible"
          accessibilityRole="search"
          icon={<MagnifyingGlassIcon />}
          clearable
          clearLabel="Clear search"
        />
      </ScreenHeader>
      <View style={[PAGE_FRAME, styles.page, styles.under]}>
        {search.query.trim() ? (
          <SearchResults search={search} onOpen={open} onOpenBook={openBook} bottom={bottom} />
        ) : (
          <SearchPrompt
            onPick={(words) => {
              search.setQuery(words);
              inputRef.current?.focus();
            }}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  under: { paddingTop: Spacing['2'] },
});
