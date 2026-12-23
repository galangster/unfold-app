/**
 * BibleNoteSheet — bottom sheet for viewing / editing a scripture note.
 *
 * Opened from the "Note" action in the Bible reader's context menu when the
 * selected verse already has a note. Lets the user read, edit, or delete it.
 *
 * Uses a plain Modal + Animated.View instead of @gorhom/bottom-sheet to match
 * PremiumFeatureSheet and avoid the Reanimated v4 worklet freeze that library
 * causes in this project.
 */

import { useEffect, useState, useCallback } from 'react';
import {
  View,
  StyleSheet,
  Alert,
  Keyboard,
  ScrollView,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import {
  useReducedMotion,
} from 'react-native-reanimated';
import { GestureDetector } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { TrashIcon, PencilSimpleIcon } from '@/components/icons';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Spacing, } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { SheetHandle } from '@/components/ui/SheetHandle';
import type { BibleHighlight } from '@/lib/store';
import { formatScriptureReference } from '@/lib/bible-constants';
import { Button } from '@/components/ui/Button';
import { useSheetDrag, useSheetMotion } from '@/components/ui/useSheetMotion';
import { SheetFrame } from '@/components/ui/SheetFrame';
import { Input } from '@/components/ui/Input';

interface BibleNoteSheetProps {
  highlight: BibleHighlight | null;
  onClose: () => void;
  onSave: (id: string, note: string) => void;
  onDelete: (id: string) => void;
}


export function BibleNoteSheet({ highlight, onClose, onSave, onDelete }: BibleNoteSheetProps) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState('');
  // Keep last non-null highlight so the slide-out animation still has content.
  const [displayed, setDisplayed] = useState<BibleHighlight | null>(highlight);

  const visible = !!highlight;
  const sheetMotion = useSheetMotion({ visible, reducedMotion: Boolean(reducedMotion) });
  const { slideOut } = sheetMotion;

  useEffect(() => {
    if (highlight) {
      setDisplayed(highlight);
      setIsEditing(false);
      setDraft(highlight.note ?? '');
    }
  }, [highlight?.id, highlight?.note]);

  /**
   * Commit a non-empty, changed draft through the same path as the explicit
   * Save button (Apple Notes behavior: never ask, just save). Returns true if
   * a save happened. An empty draft is never committed here, so dismissing
   * after clearing the text leaves the note untouched — deleting still goes
   * through the explicit Delete flow (which removes note-only highlights).
   */
  const commitDraft = useCallback(() => {
    if (!displayed) return false;
    const trimmed = draft.trim();
    if (!trimmed || trimmed === (displayed.note ?? '').trim()) return false;
    onSave(displayed.id, trimmed);
    return true;
  }, [displayed, draft, onSave]);

  // Swipe-down dismiss: always a light haptic (drag feedback), commit first.
  const dismiss = useCallback(() => {
    commitDraft();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Keyboard.dismiss();
    slideOut(onClose);
  }, [commitDraft, onClose, slideOut]);

  // Backdrop tap / hardware back: commit-then-close; light haptic on successful
  // save only (matches the Notebook components' save haptic).
  const handleDismiss = useCallback(() => {
    if (commitDraft()) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    Keyboard.dismiss();
    slideOut(onClose);
  }, [commitDraft, onClose, slideOut]);

  const panGesture = useSheetDrag(sheetMotion, dismiss);

  const active = displayed;

  const handleSave = () => {
    if (!active) return;
    const trimmed = draft.trim();
    if (trimmed === (active.note ?? '').trim()) {
      setIsEditing(false);
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onSave(active.id, trimmed);
    setIsEditing(false);
    Keyboard.dismiss();
  };

  const handleDelete = () => {
    if (!active) return;
    Alert.alert(
      'Delete note?',
      'This will remove the note from this verse.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            onDelete(active.id);
            slideOut(onClose);
          },
        },
      ],
    );
  };

  if (!visible || !active) return null;

  const refStr = formatScriptureReference(active.bookName, active.chapter, active.verseStart, active.verseEnd);

  return (
    <SheetFrame
      visible={visible}
      motion={sheetMotion}
      onDismiss={handleDismiss}
      avoidKeyboard
      maxHeight="85%"
      testID="bible-note-sheet"
      style={styles.sheet}
    >
      <GestureDetector gesture={panGesture}>
        <SheetHandle />
      </GestureDetector>

      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
        <Text accessibilityRole="header" style={[styles.reference, { color: colors.accent }]}>
          {refStr} ({active.translation})
        </Text>
        <Text style={[styles.verseText, { color: colors.textMuted }]} numberOfLines={3}>
          {active.text}
        </Text>

        {isEditing ? (
          <Input
            testID="bible-note-input"
            value={draft}
            onChangeText={setDraft}
            placeholder="Write a note..."
            multiline
            scrollEnabled={false}
            autoFocus
            maxLength={1000}
            containerStyle={styles.input}
          />
        ) : (
          <Text style={[styles.noteBody, { color: colors.text }]}>
            {active.note?.trim() || 'No note yet.'}
          </Text>
        )}

      </ScrollView>

        <View style={styles.actionRow}>
          <Button
            variant="destructive"
            destructiveStyle="outline"
            size="lg"
            haptic={false}
            label="Delete"
            icon={<TrashIcon />}
            style={styles.saveButton}
            onPress={handleDelete}
            accessibilityLabel="Delete note"
          />

          {isEditing ? (
            <Button
              size="lg"
              haptic={false}
              label="Save"
              onPress={handleSave}
              testID="bible-note-save"
              style={styles.saveButton}
            />
          ) : (
            <Button
              variant="secondary"
              size="lg"
              haptic={false}
              label="Edit"
              icon={<PencilSimpleIcon />}
              style={styles.saveButton}
              onPress={() => setIsEditing(true)}
              accessibilityLabel="Edit note"
              testID="bible-note-edit"
            />
          )}
        </View>
    </SheetFrame>
  );
}

const styles = StyleSheet.create({
  sheet: {
    paddingBottom: Spacing[9],
  },
  content: {
    paddingHorizontal: Spacing['6'],
    paddingTop: Spacing['2'],
  },
  reference: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.footnote,
    marginBottom: Spacing['1.5'],
  },
  verseText: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.sm,
    lineHeight: Leading[20],
    marginBottom: Spacing['4'],
    fontStyle: 'normal',
  },
  noteBody: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.base,
    lineHeight: Leading[24],
    marginBottom: Spacing['6'],
    minHeight: 80,
  },
  input: { minHeight: 110, marginBottom: Spacing[4] },
  actionRow: {
    paddingHorizontal: Spacing['6'],
    paddingTop: Spacing['3'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['3'],
  },
  saveButton: { flex: 1 },
});
