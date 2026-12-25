import { useCallback, useEffect, useMemo, useRef } from 'react';
import { FlatList, StyleSheet, View, type ListRenderItemInfo } from 'react-native';
import { MonthHeader } from '@/components/journal/MonthHeader';
import { NotepadIcon, PlusIcon } from '@/components/icons';
import { EmptyState } from '@/components/ui/EmptyState';
import { PressScale } from '@/components/ui/PressScale';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { IconSize, IconWeight, Page, PressOpacity, Reach, Size } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useAmbientPlayerScrollPadding } from '@/lib/ambient-sound-chrome';
import { Touch } from '@/lib/haptics';
import { buildJournalMonthMarkers } from '@/lib/journal-month-groups';
import { noteDate, type NoteOrder } from '@/lib/note-order';
import type { Note, NoteFolder } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { NoteCard } from './NoteCard';

interface NotesPageProps {
  /** The folder's name, or what else the list holds. */
  title: string;
  /** What it says when it holds none. */
  empty: string;
  notes: Note[];
  order: NoteOrder;
  /** The note on the facing page. One that has nothing saved yet has no row. */
  openId?: string;
  /** The folders to name on the cards, when the list holds more than one. */
  folders?: NoteFolder[];
  onBack: () => void;
  onOpen: (note: Note) => void;
  onNew: () => void;
}

/** Rows drawn before the first frame, for a note that is not near the top. */
const MOST_AT_FIRST = 40;

/** The notebook's list, on the page beside the open note. */
export function NotesPage({ title, empty, notes, order, openId, folders, onBack, onOpen, onNew }: NotesPageProps) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const paddingBottom = useAmbientPlayerScrollPadding(100);
  const months = useMemo(
    () => (order === 'title' ? [] : buildJournalMonthMarkers(notes, (note) => noteDate(note, order), 'note')),
    [notes, order],
  );
  const foldersById = useMemo(() => new Map(folders?.map((folder) => [folder.id, folder])), [folders]);

  const listRef = useRef<FlatList<Note>>(null);
  const openAt = openId ? notes.findIndex(({ id }) => id === openId) : -1;

  // It opens where the note is, however far down the notebook that was. A long
  // way down, the first move is a guess that the rows drawn there put right.
  const placed = useRef(false);
  const height = useRef(0);
  const placeList = useCallback(() => {
    if (placed.current || height.current === 0) return;
    placed.current = true;
    if (openAt > 0) listRef.current?.scrollToIndex({ index: openAt, viewPosition: 0.5, animated: false });
  }, [openAt]);

  // An edit can move the open note to the top, and the list goes with it. The
  // list stays where it is when only other notes come and go, and when the
  // reader picks a note there: that saves the open one, which may move too.
  const picked = useRef(false);
  const openNote = notes[openAt];
  const last = useRef({ openId, openAt, openNote });
  useEffect(() => {
    const before = last.current;
    last.current = { openId, openAt, openNote };
    const moved = before.openAt !== openAt && before.openNote !== openNote && (before.openId === openId || before.openId === undefined);
    if (moved && openAt >= 0 && placed.current && !picked.current) {
      listRef.current?.scrollToIndex({ index: openAt, viewPosition: 0.5, animated: !reducedMotion });
    }
    if (before.openId !== openId) picked.current = false;
  }, [openId, openAt, openNote, reducedMotion]);

  const handleOpen = useCallback((note: Note) => {
    picked.current = note.id !== last.current.openId;
    onOpen(note);
  }, [onOpen]);

  const renderNote = useCallback(({ item, index }: ListRenderItemInfo<Note>) => {
    const month = months[index];
    return (
      <View style={styles.row}>
        {month ? <MonthHeader marker={month} /> : null}
        <NoteCard
          note={item}
          index={index}
          folder={item.folderId ? foldersById.get(item.folderId) : undefined}
          dated={noteDate(item, order)}
          open={item.id === openId}
          onPress={handleOpen}
        />
      </View>
    );
  }, [months, foldersById, order, openId, handleOpen]);

  return (
    <View style={styles.page} testID="notes-beside">
      <ScreenHeader
        title={title}
        onBack={onBack}
        right={
          <PressScale
            onPress={() => {
              Touch.press();
              onNew();
            }}
            hitSlop={Reach.base}
            activeOpacity={PressOpacity.default}
            style={styles.newNote}
            accessibilityRole="button"
            accessibilityLabel="Create new note"
          >
            <PlusIcon size={IconSize['2xl']} color={colors.accent} weight={IconWeight.base} />
          </PressScale>
        }
      />
      <FlatList
        ref={listRef}
        data={notes}
        keyExtractor={(note) => note.id}
        renderItem={renderNote}
        initialNumToRender={Math.min(Math.max(12, openAt + 6), MOST_AT_FIRST)}
        onLayout={({ nativeEvent }) => {
          height.current = nativeEvent.layout.height;
          placeList();
        }}
        onContentSizeChange={placeList}
        onScrollBeginDrag={() => {
          placed.current = true;
        }}
        onScrollToIndexFailed={({ index, averageItemLength }) => {
          placed.current = false;
          listRef.current?.scrollToOffset({ offset: index * averageItemLength, animated: false });
        }}
        // One press opens another note, also while the keyboard is up for this one.
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingBottom }}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={<EmptyState compact icon={NotepadIcon} title={empty} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  row: { paddingHorizontal: Page.gutter },
  newNote: { width: Size.touch, height: Size.touch, alignItems: 'center', justifyContent: 'center' },
});
