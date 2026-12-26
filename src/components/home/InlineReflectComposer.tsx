import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AppState, View, StyleSheet } from 'react-native';
import { CrisisHelp } from '@/components/journal/CrisisHelp';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { WritingField } from '@/components/ui/WritingField';

import { Type, Typography } from '@/constants/typography';
import { Corner } from '@/constants/radius';
import { Spacing, Size } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { alpha } from '@/components/ui';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { createAutosaveController, shouldFlushAutosaveOnAppState } from '@/lib/autosave-controller';
import { dropJournalDraft, keepJournalDraft } from '@/lib/writing-drafts';
import { reflectionComposerPlaceholder } from '@/constants/daily-copy';
import { rebaseJournalDraft } from '@/lib/journal-entry-merge';
import { flushUnfoldStoreOnLeaving } from '@/lib/store';
import { copyVariationFor } from '@/lib/copy-variation';
import {
  captureSyncSession,
  isSyncSessionCurrent,
} from '@/lib/sync-session-fence';
import type { ReflectionStatus } from './compute-devotional-state';
import { Tint } from '@/constants/tint';

// Cap growth so a long entry pushes the user into the full journal instead of
// turning the home card into an editor.
const MIN_HEIGHT = 56;
const MAX_HEIGHT = 132;

interface Props {
  /** Existing free-write content for the day (prefills the field). */
  initialDraft: string;
  /** The day's saved words now, also while the field is in use. Undefined without an entry. */
  storedText?: string;
  /** Reads those words at once, for a save made before the field has rendered them. */
  readStoredText?: () => string | undefined;
  reflectionStatus: ReflectionStatus;
  /** Persist the draft. Called debounced while typing and flushed on blur/unmount. */
  onSaveDraft: (text: string) => void;
  /** The day it writes to. Each keystroke is kept for it until a save, so a crash loses nothing. */
  day?: { devotionalId: string; dayNumber: number };
  /** Open the full journal (SOAP, questions, prayer). */
  onOpenFull: () => void;
  /** Demoted re-read action, rendered as a quiet link beside the reflect link. */
  onReadAgain?: () => void;
  /** Today uses focus as the edit-session boundary for a completed day. */
  onFocus?: () => void;
  onBlur?: () => void;
  /** False when Today is no longer the active screen. */
  screenFocused?: boolean;
}

/**
 * Inline free-write field on the completed devotional card.
 *
 * The field IS the invitation: after finishing a reading the primary action is
 * to write, in place, without navigating anywhere. Text state stays local —
 * the store save is fire-and-forget via the shared autosave controller, so a
 * journalEntries update re-rendering the card never clobbers in-flight typing.
 */
export function InlineReflectComposer({
  initialDraft,
  storedText,
  readStoredText,
  reflectionStatus,
  onSaveDraft,
  day,
  onOpenFull,
  onReadAgain,
  onFocus,
  onBlur,
  screenFocused = true,
}: Props) {
  const { colors } = useTheme();
  const [text, setText] = useState(initialDraft);
  const [inputHeight, setInputHeight] = useState(MIN_HEIGHT);
  const [isFocused, setIsFocused] = useState(false);
  // Once shown the line stays, so nothing below moves as the field loses focus.
  const [showSaveLine, setShowSaveLine] = useState(false);
  const [savedText, setSavedText] = useState<string | null>(null);
  // A different prompt each day, stable while the card is on screen.
  const [placeholder] = useState(() => reflectionComposerPlaceholder(copyVariationFor(new Date())));

  const textRef = useRef(text);
  textRef.current = text;
  const savedRef = useRef(initialDraft);
  const onSaveDraftRef = useRef(onSaveDraft);
  onSaveDraftRef.current = onSaveDraft;
  const dayRef = useRef(day);
  dayRef.current = day;
  const readStoredTextRef = useRef(readStoredText);
  readStoredTextRef.current = readStoredText;
  const [syncSession] = useState(captureSyncSession);

  const autosave = useMemo(
    () =>
      createAutosaveController({
        save: () => {
          if (!isSyncSessionCurrent(syncSession)) return;
          const letDraftGo = () => { if (dayRef.current) dropJournalDraft({ ...dayRef.current, field: 'content' }); };
          if (textRef.current === savedRef.current) {
            letDraftGo();
            return;
          }
          // A change that removes this field, such as a finished reflection
          // from another device, unmounts it before its effect can run.
          const stored = readStoredTextRef.current?.();
          if (stored !== undefined && stored !== savedRef.current) {
            textRef.current = rebaseJournalDraft(savedRef.current, stored, textRef.current);
            setText(textRef.current);
          }
          savedRef.current = textRef.current;
          if (stored !== textRef.current) onSaveDraftRef.current(textRef.current);
          letDraftGo();
          setSavedText(textRef.current);
        },
      }),
    [syncSession],
  );

  // The full journal and a sync write the same entry while this field stays
  // mounted. A save writes the field's whole text, so it must hold their words
  // before the next one. A layout effect runs before a pending autosave can.
  useLayoutEffect(() => {
    const base = savedRef.current;
    if (storedText === undefined || storedText === base) return;
    savedRef.current = storedText;
    const next = rebaseJournalDraft(base, storedText, textRef.current);
    if (next !== storedText) autosave.schedule();
    if (next === textRef.current) return;
    textRef.current = next;
    setText(next);
  }, [autosave, storedText]);

  // Flush pending text on unmount (tab switch, state change) so nothing is lost.
  useEffect(() => () => { autosave.flush(); }, [autosave]);

  // iOS can stop the app soon after it leaves the screen, before the timer runs.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (!shouldFlushAutosaveOnAppState(nextState)) return;
      // The store's own flush ran before this one, so write these words out too.
      if (autosave.flush()) flushUnfoldStoreOnLeaving();
    });
    return () => subscription.remove();
  }, [autosave]);

  useEffect(() => {
    if (screenFocused) return;
    setIsFocused(false);
    autosave.flush();
    onBlur?.();
  }, [autosave, onBlur, screenFocused]);

  const handleChange = useCallback((value: string) => {
    // iOS can correct a word as the field loses focus: the blur then saves
    // before the change has rendered.
    textRef.current = value;
    setText(value);
    if (dayRef.current) keepJournalDraft({ ...dayRef.current, field: 'content', base: savedRef.current, text: value });
    autosave.schedule();
  }, [autosave]);

  const handleFocus = useCallback(() => {
    setIsFocused(true);
    setShowSaveLine(true);
    onFocus?.();
  }, [onFocus]);

  const handleBlur = useCallback(() => {
    setIsFocused(false);
    autosave.flush();
    onBlur?.();
  }, [autosave, onBlur]);

  // Until it is touched the field is one quiet line, so Today does not open on a form.
  // Answers given elsewhere count as touched, and keep their way back.
  const resting = reflectionStatus !== 'started' && !isFocused && !showSaveLine && text.length === 0;
  const isSaved = savedText !== null && savedText === text && text.trim().length > 0;

  const fullLinkLabel = reflectionStatus === 'started'
    ? 'Continue'
    : 'Open in Journal';

  return (
    <View>
      <View>
        {resting ? null : (
          <GlassSurface
            radius={Corner.card}
            style={[StyleSheet.absoluteFill, isFocused && { borderColor: alpha(colors.accent, Tint.bold) }]}
          >
            {null}
          </GlassSurface>
        )}
        <WritingField
          value={text}
          onChangeText={handleChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onContentSizeChange={(e) =>
            setInputHeight(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, e.nativeEvent.contentSize.height + 28)))
          }
          multiline
          placeholder={placeholder}
          placeholderTextColor={resting ? colors.accent : colors.textMuted}
          testID="home-reflect-composer"
          accessibilityLabel="Reflect on today's reading"
          accessibilityHint="Type a short reflection. It saves automatically to your journal."
          style={[
            styles.input,
            {
              height: resting ? MIN_HEIGHT : inputHeight,
              color: colors.text,
            },
            resting && styles.resting,
          ]}
        />
      </View>
      {showSaveLine && (
        <Text
          testID="home-reflect-save-line"
          accessibilityLiveRegion="polite"
          style={[styles.saveLine, { color: colors.textMuted }]}
        >
          {isSaved ? 'Saved' : 'Saves to your Journal as you write'}
        </Text>
      )}
      <CrisisHelp words={text} />
      <View style={[styles.linksRow, resting && styles.linksResting]}>
        {resting ? null : <PressFade
          onPress={onOpenFull}
          style={styles.link}
          accessibilityRole="button"
          accessibilityLabel={fullLinkLabel}
          accessibilityHint="Opens the full journal with guided questions and prayer"
        >
          <Text style={[styles.fullLink, { color: colors.accent }]}>
            {fullLinkLabel} →
          </Text>
        </PressFade>}
        {onReadAgain && (
          <PressFade
            onPress={onReadAgain}
            style={styles.link}
            accessibilityRole="button"
            accessibilityLabel="Read today's devotional again"
          >
            <Text style={[styles.readAgainLink, { color: colors.textMuted }]}>
              Read again
            </Text>
          </PressFade>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    paddingHorizontal: Spacing['4'],
    paddingTop: Spacing['3.5'],
    paddingBottom: Spacing['3.5'],
    ...Type.block.text.base,
    textAlignVertical: 'top',
  },
  resting: { textAlign: 'center' },
  linksResting: { justifyContent: 'center' },
  linksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing['4'],
  },
  // A full touch target that keeps the text where it was.
  link: {
    minHeight: Size.touch,
    justifyContent: 'center',
    flexShrink: 1,
  },
  saveLine: {
    ...Typography.cardMeta,
    marginTop: Spacing['2'],
  },
  fullLink: {
    ...Type.line.medium.sm,
  },
  readAgainLink: {
    ...Type.line.text.sm,
  },
});
