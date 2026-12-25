import { useCallback } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import { MagnifyingGlassIcon } from '@/components/icons';
import { SearchResults, submitSearch } from '@/components/bible/search/SearchResults';
import { Input } from '@/components/ui/Input';
import { Size, Spacing } from '@/constants/spacing';
import { useBibleSearch } from '@/hooks/useBibleSearch';
import type { BibleBookInfo } from '@/lib/bible-constants';
import type { BibleTranslation } from '@/lib/bible-db';

/** A place or words, typed. It stands where the books were. */
export function PickerSearch({ translation, top, bottom, onOpen, onOpenBook }: {
  translation: BibleTranslation;
  /** Room for the field, beside the buttons. */
  top: number;
  bottom: number;
  onOpen: (bookId: number, chapter: number, verse?: number) => void;
  onOpenBook: (bookId: number) => void;
}) {
  const search = useBibleSearch({ translation });
  const open = useCallback((bookId: number, chapter: number, verse?: number) => {
    Keyboard.dismiss();
    onOpen(bookId, chapter, verse);
  }, [onOpen]);
  const openBook = useCallback((book: BibleBookInfo) => {
    Keyboard.dismiss();
    onOpenBook(book.id);
  }, [onOpenBook]);
  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={[styles.field, { height: top }]}>
        <Input
          testID="bible-navigator-search"
          placeholder="John 3:16, or any words"
          autoFocus
          value={search.query}
          onChangeText={search.setQuery}
          onSubmitEditing={() => submitSearch(search, open)}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="go"
          accessibilityLabel="Search Bible books or verses"
          icon={<MagnifyingGlassIcon />}
          clearable
          clearLabel="Clear search"
        />
      </View>
      {search.query.trim() ? <SearchResults search={search} onOpen={open} onOpenBook={openBook} bottom={bottom} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Between the buttons that stand on either side of it.
  field: { paddingHorizontal: Size.touch + Spacing['2'] },
});
