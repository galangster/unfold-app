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
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Animated, {
  FadeIn,
  FadeOut,
  SlideInDown,
  SlideOutDown,
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  runOnJS,
  useReducedMotion,
} from 'react-native-reanimated';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { TrashIcon, PencilSimpleIcon } from '@/components/icons';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { Duration, Ease } from '@/constants/animations';
import { useTheme } from '@/lib/theme';
import { SheetHandle } from '@/components/ui/SheetHandle';
import type { BibleHighlight } from '@/lib/store';
import { formatScriptureReference } from '@/lib/bible-constants';
import { accentFillInk } from '@/lib/bible-hub-category-palette';

interface BibleNoteSheetProps {
  highlight: BibleHighlight | null;
  onClose: () => void;
  onSave: (id: string, note: string) => void;
  onDelete: (id: string) => void;
}

const DISMISS_THRESHOLD = 80;
const RUBBER_BAND_FACTOR = 0.3;

export function BibleNoteSheet({ highlight, onClose, onSave, onDelete }: BibleNoteSheetProps) {
  const { colors, isDark } = useTheme();
  const accentInk = accentFillInk(colors.accent, colors.contrastText ?? colors.background);
  const reducedMotion = useReducedMotion();
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState('');
  // Keep last non-null highlight so the slide-out animation still has content.
  const [displayed, setDisplayed] = useState<BibleHighlight | null>(highlight);

  const visible = !!highlight;
  const translateY = useSharedValue(0);

  useEffect(() => {
    if (highlight) {
      setDisplayed(highlight);
      setIsEditing(false);
      setDraft(highlight.note ?? '');
      translateY.value = 0;
    }
  }, [highlight?.id, highlight?.note, translateY]);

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
    onClose();
  }, [commitDraft, onClose]);

  // Backdrop tap / hardware back: commit-then-close; light haptic on successful
  // save only (matches the Notebook components' save haptic).
  const handleDismiss = useCallback(() => {
    if (commitDraft()) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    Keyboard.dismiss();
    onClose();
  }, [commitDraft, onClose]);

  const panGesture = Gesture.Pan()
    .onUpdate((event) => {
      'worklet';
      if (event.translationY < 0) {
        translateY.value = event.translationY * RUBBER_BAND_FACTOR;
      } else {
        translateY.value = event.translationY;
      }
    })
    .onEnd((event) => {
      'worklet';
      if (event.translationY > DISMISS_THRESHOLD) {
        runOnJS(dismiss)();
      } else {
        translateY.value = withSpring(0, {
          damping: 20,
          stiffness: 300,
          mass: 0.5,
          overshootClamping: true,
        });
      }
    });

  const sheetAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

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
            onClose();
          },
        },
      ],
    );
  };

  if (!visible || !active) return null;

  const refStr = formatScriptureReference(active.bookName, active.chapter, active.verseStart, active.verseEnd);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleDismiss}
    >
      <GestureHandlerRootView style={styles.gestureRoot}>
        <Animated.View
          entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
          exiting={reducedMotion ? undefined : FadeOut.duration(Duration.fast).easing(Ease.out)}
          style={styles.backdrop}
        />

        <KeyboardAvoidingView
          style={styles.avoidingView}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {/* Transparent dismiss area above the sheet */}
          <Pressable style={styles.dismissArea} onPress={handleDismiss} />

          <Animated.View
              entering={reducedMotion ? undefined : SlideInDown.duration(Duration.normal).easing(Ease.out)}
              exiting={reducedMotion ? undefined : SlideOutDown.duration(Duration.fast).easing(Ease.out)}
              testID="bible-note-sheet"
              style={[
                styles.sheet,
                { backgroundColor: colors.backgroundElevated },
                sheetAnimatedStyle,
              ]}
            >
            <GestureDetector gesture={panGesture}>
              <SheetHandle />
            </GestureDetector>

            <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
              <Text style={[styles.reference, { color: colors.accent }]}>
                {refStr} ({active.translation})
              </Text>
              <Text style={[styles.verseText, { color: colors.textSubtle }]} numberOfLines={3}>
                {active.text}
              </Text>

              {isEditing ? (
                <TextInput
                  testID="bible-note-input"
                  value={draft}
                  onChangeText={setDraft}
                  placeholder="Write a note..."
                  placeholderTextColor={colors.textHint}
                  selectionColor={colors.accent}
                  cursorColor={colors.accent}
                  multiline
                  scrollEnabled={false}
                  autoFocus
                  maxLength={1000}
                  keyboardAppearance={isDark ? 'dark' : 'light'}
                  style={[
                    styles.input,
                    {
                      color: colors.text,
                      backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
                      borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
                    },
                  ]}
                />
              ) : (
                <Text style={[styles.noteBody, { color: colors.text }]}>
                  {active.note?.trim() || 'No note yet.'}
                </Text>
              )}

            </ScrollView>

              <View style={styles.actionRow}>
                <TouchableOpacity
                  onPress={handleDelete}
                  style={[styles.actionButton, { borderColor: colors.border }]}
                  activeOpacity={PressOpacity.default}
                  accessibilityLabel="Delete note"
                >
                  <TrashIcon size={IconSize.lg} color={colors.error} weight="regular" />
                  <Text style={[styles.actionText, { color: colors.error }]}>Delete</Text>
                </TouchableOpacity>

                {isEditing ? (
                  <TouchableOpacity
                    onPress={handleSave}
                    style={[styles.saveButton, { backgroundColor: colors.accent }]}
                    activeOpacity={PressOpacity.default}
                    testID="bible-note-save"
                  >
                    <Text style={[styles.saveText, { color: accentInk }]}>Save</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    onPress={() => setIsEditing(true)}
                    style={[styles.actionButton, { borderColor: colors.border }]}
                    activeOpacity={PressOpacity.default}
                    testID="bible-note-edit"
                    accessibilityLabel="Edit note"
                  >
                    <PencilSimpleIcon size={IconSize.lg} color={colors.text} weight="regular" />
                    <Text style={[styles.actionText, { color: colors.text }]}>Edit</Text>
                  </TouchableOpacity>
                )}
              </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  gestureRoot: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  avoidingView: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  dismissArea: {
    flex: 1,
  },
  sheet: {
    borderTopLeftRadius: Radius['2xl'],
    borderTopRightRadius: Radius['2xl'],
    paddingBottom: Spacing[9],
    maxHeight: '85%',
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
  input: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.base,
    lineHeight: Leading[22],
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: Spacing['3'],
    paddingTop: Spacing['3'],
    paddingBottom: Spacing['3'],
    minHeight: 110,
    textAlignVertical: 'top',
    marginBottom: Spacing['4'],
  },
  actionRow: {
    paddingHorizontal: Spacing['6'],
    paddingTop: Spacing['3'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['3'],
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing[2],
    paddingVertical: Spacing[3],
    borderRadius: Radius.card,
    borderWidth: 1,
  },
  actionText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.sm,
  },
  saveButton: {
    flex: 1,
    paddingVertical: Spacing['3.5'],
    borderRadius: Radius.card,
    alignItems: 'center',
  },
  saveText: {
    fontFamily: FontFamily.uiSemiBold,
    fontSize: FontSize.sm,
  },
});
