import { Arrive } from '@/lib/arrive';
import { memo, useCallback, useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import {
  StarIcon,
  MicrophoneStageIcon,
  SunHorizonIcon,
  BookOpenIcon,
  HandsPrayingIcon,
  NoteIcon,
} from '@/components/icons';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { stagger } from '@/constants/animations';
import { useTheme } from '@/lib/theme';
import { Spacing, IconSize, IconWeight, Stroke } from '@/constants/spacing';
import { LitWords } from '@/components/ui/LitWords';
import { foldWords, holdsAWord, wordsAround } from '@/lib/word-search';
import { ScriptureRefPill } from './ScriptureRefPill';
import { noteChecklist, noteHeading, plainNoteWords } from '@/lib/note-html';
import { formatRelativeDate } from '@/lib/format-relative-date';
import { formatJournalDay } from '@/lib/journal-month-groups';

import type { Note, NoteCategory, NoteFolder } from '@/lib/store';
import { Touch } from '@/lib/haptics';
import { Type } from '@/constants/typography';
import { Corner, Radius } from '@/constants/radius';
import { Tint } from '@/constants/tint';
import { alpha } from '@/components/ui/utils/alpha';

// Re-export for convenience
export type { Note, NoteCategory };

// Map categories to their phosphor icons and display labels
const CATEGORY_CONFIG: Record<NoteCategory, { Icon: typeof NoteIcon; label: string }> = {
  sermon: { Icon: MicrophoneStageIcon, label: 'Sermon' },
  'quiet-time': { Icon: SunHorizonIcon, label: 'Quiet time' },
  study: { Icon: BookOpenIcon, label: 'Study' },
  prayer: { Icon: HandsPrayingIcon, label: 'Prayer' },
  general: { Icon: NoteIcon, label: 'General' },
};

/** What the card's quiet line says. */
function noteFacts(note: Note, dated: string) {
  // Synced and restored notes carry whatever category the server holds, so an
  // unknown one shows as General instead of taking the whole list down. General
  // only means the note has no kind, so it goes unsaid.
  const config = CATEGORY_CONFIG[note.category] ?? CATEGORY_CONFIG.general;
  const checklist = noteChecklist(note.content);
  return {
    kind: config === CATEGORY_CONFIG.general ? null : config,
    date: formatRelativeDate(dated),
    checklist: checklist && `${checklist.done} of ${checklist.total} done`,
  };
}

/** The whole card in one sentence, for VoiceOver. */
export function noteLabel(note: Note, folder?: NoteFolder, query = '', dated = note.updatedAt): string {
  const { kind, date, checklist } = noteFacts(note, dated);
  return [
    noteHeading(note).title,
    note.isFavorite ? 'favorite' : null,
    kind?.label,
    date,
    folder ? `in ${folder.name}` : null,
    checklist,
    note.scriptureRefs[0]?.reference,
    note.tags.length > 0 ? `tags: ${note.tags.join(', ')}` : null,
    query && wordsAround(plainNoteWords(note.content), query),
  ].filter(Boolean).join(', ');
}

interface NoteCardProps {
  note: Note;
  onPress: (note: Note) => void;
  onLongPress?: (note: Note) => void;
  /** Index for staggered entry animation */
  index?: number;
  /** The folder to name on the card, when the list holds more than one. */
  folder?: NoteFolder;
  /** What was searched for. The card shows the words around it. */
  query?: string;
  /** The date it goes by, when that is not its last edit. */
  dated?: string;
  /** Whether it is the note on the facing page. Leave out where no note stands beside the list. */
  open?: boolean;
  /** What VoiceOver reads, when the parent has worked it out. */
  label?: string;
}

/**
 * A note in the notebook's list: its day, its name and its first lines.
 * Memoized (WR-24): parent screens re-render on scroll/search state changes.
 */
export const NoteCard = memo(function NoteCard({ note, onPress, onLongPress, index = 0, folder, query = '', dated = note.updatedAt, open, label }: NoteCardProps) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const { title: displayTitle, preview } = useMemo(() => noteHeading(note), [note]);
  const around = useMemo(() => (query ? wordsAround(plainNoteWords(note.content), query) : null), [note.content, query]);
  const { kind, date, checklist } = useMemo(() => noteFacts(note, dated), [note, dated]);

  const handlePress = useCallback(() => {
    Touch.tap();
    onPress(note);
  }, [note, onPress]);

  const handleLongPress = useCallback(() => {
    if (onLongPress) {
      Touch.press();
      onLongPress(note);
    }
  }, [note, onLongPress]);

  // Two tags, then "+N more", and one verse. What a search found comes first.
  const foundFirst = <T,>(items: readonly T[], name: (item: T) => string) => (
    query ? [...items].sort((a, b) => Number(holdsAWord(foldWords(name(b)), query)) - Number(holdsAWord(foldWords(name(a)), query))) : items
  );
  const visibleTags = foundFirst(note.tags, (tag) => tag).slice(0, 2);
  const [scriptureRef] = foundFirst(note.scriptureRefs, ({ reference }) => reference);
  const extraTagCount = note.tags.length - visibleTags.length;

  return (
    // Stagger capped so rows mounting late (virtualized list, deep scroll)
    // don't wait out a delay proportional to their index.
    <Animated.View entering={reducedMotion ? undefined : Arrive.soft(stagger(index))}>
      <PressFade
        onPress={handlePress}
        onLongPress={handleLongPress}
        accessibilityRole="button"
        accessibilityLabel={label ?? noteLabel(note, folder, query, dated)}
        accessibilityState={open === undefined ? undefined : { selected: open }}
      >
        <View style={[styles.card, { borderBottomColor: colors.border }, open && [styles.open, { backgroundColor: alpha(colors.accent, Tint.firm) }]]}>
          <View style={styles.dateColumn}>
            <Text style={[styles.day, { color: colors.textMuted }]}>{formatJournalDay(dated)}</Text>
          </View>

          <View style={styles.content}>
            <View style={styles.titleRow}>
              <Text
                style={[styles.title, { color: colors.text }]}
                numberOfLines={2}
              >
                <LitWords text={displayTitle} query={query} />
              </Text>
              {note.isFavorite && (
                <StarIcon size={IconSize.sm} color={colors.accent} weight={IconWeight.on} />
              )}
            </View>

            {scriptureRef && (
              <View style={styles.scriptureRow}>
                <ScriptureRefPill reference={scriptureRef} />
              </View>
            )}

            {around || preview ? (
              <Text style={[styles.preview, { color: colors.textMuted }]} numberOfLines={2}>
                <LitWords text={around ?? preview} query={query} />
              </Text>
            ) : null}

            <View style={styles.metadataRow}>
              {kind && <kind.Icon size={IconSize.sm} color={colors.textSubtle} weight={IconWeight.base} />}
              <Text style={[styles.metadataText, { color: colors.textMuted }]}>
                {[kind?.label, date, checklist].filter(Boolean).join(' · ')}
              </Text>

              {folder && (
                <View style={styles.folder}>
                  <View style={[styles.folderDot, { backgroundColor: folder.color ?? colors.textSubtle }]} />
                  <Text numberOfLines={1} style={[styles.metadataText, styles.folderName, { color: colors.textMuted }]}>{folder.name}</Text>
                </View>
              )}

              {visibleTags.map((tag) => (
                <Text key={tag} style={[styles.tagText, { color: colors.accent }]}>
                  #<LitWords text={tag} query={query} />
                </Text>
              ))}

              {extraTagCount > 0 && (
                <Text style={[styles.metadataText, { color: colors.textMuted }]}>
                  +{extraTagCount} more
                </Text>
              )}
            </View>
          </View>
        </View>
      </PressFade>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  card: {
    minHeight: 112,
    paddingVertical: Spacing['4'],
    borderBottomWidth: Stroke.hair,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing['3'],
  },
  // Lit out to the edges of its words' row, which stay where they are.
  open: {
    marginHorizontal: -Spacing['3'],
    paddingHorizontal: Spacing['3'],
    borderRadius: Corner.card,
  },
  dateColumn: {
    width: Spacing['9'],
    alignItems: 'center',
  },
  day: {
    ...Type.block.title['2xl'],
  },
  content: {
    flex: 1,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing['1'],
    gap: Spacing['2'],
  },
  title: {
    flex: 1,
    ...Type.block.title.lg,
  },
  scriptureRow: {
    marginBottom: Spacing['1.5'],
  },
  preview: {
    ...Type.block.text.sm,
    marginBottom: Spacing['1.5'],
  },
  metadataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['2'],
    flexWrap: 'wrap',
  },
  metadataText: {
    ...Type.read.text.xs,
  },
  folder: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    gap: Spacing['1.5'],
  },
  folderDot: {
    width: Spacing['1.5'],
    height: Spacing['1.5'],
    borderRadius: Radius.full,
  },
  folderName: { flexShrink: 1 },
  tagText: {
    ...Type.read.text.xs,
  },
});
