/**
 * ScriptureSearchSheet — Modal bottom sheet for searching and inserting
 * scripture references into notes.
 *
 * Uses React Native Modal for reliability across all screen contexts.
 * Sheet is fully opaque and renders above all other UI elements.
 *
 * UX Flow:
 *   1. Sheet opens with auto-focused text input
 *   2. User types a reference (e.g. "John 3:16")
 *   3. 500ms debounce, then parse + fetch verse text
 *   4. Preview card shows the verse in a subtly tinted, hairline-bordered card
 *   5. "Insert" button inserts blockquote into the TipTap editor
 *
 * Existing scripture refs show as quick-tap pills for fast re-insertion.
 */

import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import {
  View,
  TouchableOpacity,
  TextInput,
  Modal,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Keyboard,
  type LayoutChangeEvent,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { GestureHandlerRootView, Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  FadeOut,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  runOnJS,
  Easing,
  useReducedMotion,
} from 'react-native-reanimated';
import { Typography } from '@/constants/typography';

// Animation config
const OFFSCREEN = 500;
const SLIDE_IN = { duration: Duration.slow, easing: Easing.out(Easing.cubic) };
const DISMISS_DURATION = 180;
const SWIPE_THRESHOLD = 80;
const VELOCITY_THRESHOLD = 500;
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import {
  adaptiveFrameStyle,
  adaptiveSafeGutterStyle,
  keyboardAdjustedSheetBodyMaxHeight,
  keyboardAdjustedSheetMaxHeight,
  keyboardAdjustedSheetPaddingBottom,
} from '@/lib/adaptive-layout';
import * as Haptics from 'expo-haptics';
import {
  BookBookmarkIcon,
  MagnifyingGlassIcon,
  ArrowRightIcon,
  WarningCircleIcon,
  XIcon,
} from '@/components/icons';
import { FontFamily, FontSize, Tracking, Leading } from '@/constants/fonts';
import { Duration, Ease } from '@/constants/animations';
import { Radius } from '@/constants/radius';
import { Shadow } from '@/constants/shadows';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { alpha } from '@/components/ui';
import { SheetHandle } from '@/components/ui/SheetHandle';
import { fetchVerseLocal, fetchVerse, type VerseResult } from '@/lib/bible-api';
import { parseScriptureReferences } from '@/lib/scripture-parser';
import { referenceToRoute } from '@/lib/bible-constants';
import type { ScriptureRef } from '@/lib/store';
import { logger } from '@/lib/logger';
import { useLatestRequest } from '@/hooks/useLatestRequest';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ScriptureSearchSheetProps {
  visible: boolean;
  onClose: () => void;
  onInsert: (data: {
    reference: string;
    text: string;
    scriptureRef: ScriptureRef;
  }) => void;
  existingRefs?: ScriptureRef[];
}

type SearchState = 'idle' | 'searching' | 'found' | 'not-found' | 'error';

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function ScriptureSearchSheet({
  visible,
  onClose,
  onInsert,
  existingRefs = [],
}: ScriptureSearchSheetProps) {
  const { colors, isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const adaptiveLayout = useAdaptiveLayout();
  const sheetFrameStyle = adaptiveFrameStyle(adaptiveLayout.sheetMaxWidth);
  const inputRef = useRef<TextInput>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const translateY = useSharedValue(OFFSCREEN);
  const dismissing = useRef(false);

  const [query, setQuery] = useState('');
  const [searchState, setSearchState] = useState<SearchState>('idle');
  const [verseResult, setVerseResult] = useState<VerseResult | null>(null);
  const [parsedRef, setParsedRef] = useState<ScriptureRef | null>(null);
  const [containerHeight, setContainerHeight] = useState(0);
  const [chromeHeight, setChromeHeight] = useState(0);
  // Only the latest lookup may write results: the debounce cancels timers,
  // not in-flight fetches.
  const searchRequest = useLatestRequest();
  const sheetPaddingBottom = keyboardAdjustedSheetPaddingBottom(insets.bottom);
  const sheetMaxHeight = keyboardAdjustedSheetMaxHeight(
    containerHeight,
    adaptiveLayout.height,
  );
  const bodyMaxHeight = keyboardAdjustedSheetBodyMaxHeight({
    containerHeight,
    chromeHeight,
    paddingBottom: sheetPaddingBottom,
    fallbackHeight: adaptiveLayout.height,
  });

  const handleContainerLayout = useCallback((event: LayoutChangeEvent) => {
    const height = event.nativeEvent.layout.height;
    setContainerHeight((prev) => (prev === height ? prev : height));
  }, []);

  const handleChromeLayout = useCallback((event: LayoutChangeEvent) => {
    const height = event.nativeEvent.layout.height;
    setChromeHeight((prev) => (prev === height ? prev : height));
  }, []);

  // Spring in when sheet opens, reset state
  useEffect(() => {
    // The sheet stays mounted while hidden; a lookup still in flight at close
    // must not repopulate the next open.
    searchRequest.invalidate();
    if (visible) {
      dismissing.current = false;
      setQuery('');
      setSearchState('idle');
      setVerseResult(null);
      setParsedRef(null);
      translateY.value = OFFSCREEN;
      translateY.value = withTiming(0, SLIDE_IN);
      // A dismiss inside the first 350 ms must not raise the keyboard again.
      const focusTimer = setTimeout(() => {
        if (!dismissing.current) inputRef.current?.focus();
      }, 350);
      return () => clearTimeout(focusTimer);
    }
  }, [searchRequest, visible, translateY]);

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const dismissSheet = useCallback(() => {
    if (dismissing.current) return;
    dismissing.current = true;
    Keyboard.dismiss();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    translateY.value = withTiming(OFFSCREEN, { duration: DISMISS_DURATION });
    setTimeout(onClose, DISMISS_DURATION);
  }, [onClose, translateY]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .onUpdate((e) => {
          if (e.translationY > 0) {
            translateY.value = e.translationY;
          }
        })
        .onEnd((e) => {
          if (e.translationY > SWIPE_THRESHOLD || e.velocityY > VELOCITY_THRESHOLD) {
            translateY.value = withTiming(OFFSCREEN, { duration: DISMISS_DURATION });
            runOnJS(dismissSheet)();
          } else {
            translateY.value = withTiming(0, SLIDE_IN);
          }
        }),
    [dismissSheet, translateY],
  );

  const sheetAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  /**
   * Fetch a verse by reference string.
   * Tries local DB first (BSB), then falls back to the API.
   */
  const fetchVerseText = useCallback(async (reference: string) => {
    const isCurrent = searchRequest.begin();
    setSearchState('searching');
    setVerseResult(null);
    setParsedRef(null);

    try {
      let result = await fetchVerseLocal(reference, 'BSB');
      if (!result) {
        result = await fetchVerse(reference);
      }
      if (!isCurrent()) return;

      if (result) {
        setVerseResult(result);
        setSearchState('found');
        const parsed = referenceToRoute(result.reference);
        if (parsed) {
          setParsedRef({
            reference: result.reference,
            bookId: parsed.bookId,
            chapter: parsed.chapter,
            verse: parsed.verse,
            verseEnd: parsed.verseEnd,
          });
        }
      } else {
        setSearchState('not-found');
      }
    } catch (err) {
      if (!isCurrent()) return;
      logger.error('[ScriptureSearch] Fetch error:', err);
      setSearchState('error');
    }
  }, [searchRequest]);

  const handleQueryChange = useCallback(
    (text: string) => {
      setQuery(text);
      if (debounceRef.current) clearTimeout(debounceRef.current);

      // Any keystroke supersedes the lookup in flight, not just the next
      // debounce tick: a stale verse must not surface during the 500ms wait.
      searchRequest.invalidate();
      if (!text.trim()) {
        setSearchState('idle');
        setVerseResult(null);
        setParsedRef(null);
        return;
      }

      debounceRef.current = setTimeout(() => {
        const refs = parseScriptureReferences(text.trim());
        if (refs.length > 0) {
          fetchVerseText(refs[0].reference);
        } else {
          const parsed = referenceToRoute(text.trim());
          if (parsed) {
            fetchVerseText(text.trim());
          } else {
            setSearchState('not-found');
            setVerseResult(null);
            setParsedRef(null);
          }
        }
      }, 500);
    },
    [fetchVerseText, searchRequest]
  );

  const handlePillPress = useCallback(
    (ref: ScriptureRef) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setQuery(ref.reference);
      fetchVerseText(ref.reference);
    },
    [fetchVerseText]
  );

  const handleInsert = useCallback(() => {
    if (!verseResult || !parsedRef || dismissing.current) return;
    dismissing.current = true;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Keyboard.dismiss();
    onInsert({
      reference: verseResult.reference,
      text: verseResult.text,
      scriptureRef: parsedRef,
    });
    setQuery('');
    setSearchState('idle');
    setVerseResult(null);
    setParsedRef(null);
    translateY.value = withTiming(OFFSCREEN, { duration: DISMISS_DURATION });
    setTimeout(onClose, DISMISS_DURATION);
  }, [verseResult, parsedRef, onInsert, onClose, translateY]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={dismissSheet}
    >
      <GestureHandlerRootView style={sheetStyles.modalContainer}>
        <KeyboardAvoidingView
          style={sheetStyles.modalContainer}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View
            style={[sheetStyles.modalContainer, { marginTop: insets.top }]}
            onLayout={handleContainerLayout}
          >
          {/* Transparent dismiss area */}
          <TouchableOpacity
            style={sheetStyles.dismissArea}
            activeOpacity={PressOpacity.none}
            onPress={dismissSheet}
          />

          {/* Sheet — single unified surface, slides up from bottom */}
          <View
            pointerEvents="box-none"
            style={[adaptiveSafeGutterStyle(insets.left, insets.right), { width: '100%' }]}
          >
            <Animated.View
              style={[
                sheetStyles.sheet,
                sheetAnimatedStyle,
                sheetFrameStyle,
                {
                  backgroundColor: colors.backgroundElevated,
                  paddingBottom: sheetPaddingBottom,
                  maxHeight: sheetMaxHeight,
                },
              ]}
            >
              <View onLayout={handleChromeLayout}>
              <GestureDetector gesture={panGesture}>
                <SheetHandle />
              </GestureDetector>

                <View style={[sheetStyles.header, sheetStyles.headerPad]}>
                  <BookBookmarkIcon size={IconSize.xl} color={colors.accent} weight="light" />
                  <Text style={[sheetStyles.headerTitle, { color: colors.text }]}>
                    Insert Scripture
                  </Text>
                  <TouchableOpacity
                    onPress={dismissSheet}
                    accessibilityRole="button"
                    accessibilityLabel="Close scripture search"
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    style={sheetStyles.closeButton}
                  >
                    <XIcon size={IconSize.lg} color={colors.textSubtle} weight="light" />
                  </TouchableOpacity>
                </View>
              </View>

              <ScrollView
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                style={{ maxHeight: bodyMaxHeight }}
                contentContainerStyle={sheetStyles.content}
              >
                {/* Search input */}
                <View
                  style={[
                    sheetStyles.inputContainer,
                    {
                      backgroundColor: colors.background,
                      borderColor: query.trim() ? alpha(colors.accent, 0.25) : colors.border,
                    },
                  ]}
                >
                  <MagnifyingGlassIcon
                    size={IconSize.md}
                    color={colors.textHint}
                    weight="light"
                    style={sheetStyles.inputIcon}
                  />
                  <TextInput
                    ref={inputRef}
                    value={query}
                    onChangeText={handleQueryChange}
                    placeholder='e.g. John 3:16, Psalm 23:1-6'
                    placeholderTextColor={colors.textHint}
                    selectionColor={colors.accent}
                    cursorColor={colors.accent}
                    style={[sheetStyles.input, { color: colors.text }]}
                    autoCorrect={false}
                    autoCapitalize="words"
                    returnKeyType="search"
                    accessibilityLabel="Scripture reference input"
                    accessibilityHint="Type a Bible reference to search"
                  />
                </View>

                {/* Quick-access pills for existing refs */}
                {existingRefs.length > 0 && searchState === 'idle' && (
                  <View style={sheetStyles.pillSection}>
                    <Text style={[sheetStyles.pillLabel, { color: colors.textHint }]}>
                      Recent references
                    </Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={sheetStyles.pillRow}
                      style={sheetStyles.pillScroll}
                    >
                      {existingRefs.map((ref, idx) => (
                        <TouchableOpacity
                          key={`${ref.reference}-${idx}`}
                          onPress={() => handlePillPress(ref)}
                          activeOpacity={PressOpacity.default}
                          style={[
                            sheetStyles.pill,
                            { backgroundColor: alpha(colors.accent, 0.05) },
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={`Insert ${ref.reference}`}
                        >
                          <Text
                            style={[sheetStyles.pillText, { color: colors.accent }]}
                            numberOfLines={1}
                          >
                            {ref.reference}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                )}

                {/* Search state feedback */}
                {searchState === 'searching' && (
                  <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)} style={sheetStyles.stateContainer}>
                    <ActivityIndicator size="small" color={colors.accent} />
                    <Text style={[sheetStyles.stateText, { color: colors.textMuted }]}>
                      Searching...
                    </Text>
                  </Animated.View>
                )}

                {searchState === 'not-found' && (
                  <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)} style={sheetStyles.stateContainer}>
                    <WarningCircleIcon size={IconSize.md} color={colors.textHint} weight="light" />
                    <Text style={[sheetStyles.stateText, { color: colors.textHint }]}>
                      Verse not found. Try a reference like "John 3:16"
                    </Text>
                  </Animated.View>
                )}

                {searchState === 'error' && (
                  <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)} style={sheetStyles.stateContainer}>
                    <WarningCircleIcon size={IconSize.md} color={colors.textHint} weight="light" />
                    <Text style={[sheetStyles.stateText, { color: colors.textHint }]}>
                      Something went wrong. Please try again.
                    </Text>
                  </Animated.View>
                )}

                {/* Verse preview card */}
                {searchState === 'found' && verseResult && (
                  <Animated.View
                    entering={reducedMotion ? undefined : FadeIn.duration(Duration.slow).easing(Ease.out)}
                    exiting={reducedMotion ? undefined : FadeOut.duration(Duration.fast).easing(Ease.out)}
                    style={[
                      sheetStyles.previewCard,
                      {
                        backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.02)',
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <Text style={[sheetStyles.previewText, { color: colors.text }]} numberOfLines={6}>
                      {verseResult.text}
                    </Text>
                    <Text style={[sheetStyles.previewRef, { color: colors.textMuted }]}>
                      — {verseResult.reference}
                      {verseResult.translation ? ` (${verseResult.translation.toUpperCase()})` : ''}
                    </Text>
                  </Animated.View>
                )}

                {/* Insert button */}
                {searchState === 'found' && verseResult && parsedRef && (
                  <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).delay(100).easing(Ease.out)}>
                    <TouchableOpacity
                      onPress={handleInsert}
                      activeOpacity={PressOpacity.default}
                      style={[sheetStyles.insertButton, { backgroundColor: colors.accent }]}
                      accessibilityRole="button"
                      accessibilityLabel={`Insert ${verseResult.reference} into note`}
                    >
                      <Text style={[sheetStyles.insertButtonText, { color: colors.background }]}>
                        Insert
                      </Text>
                      <ArrowRightIcon size={IconSize.md} color={colors.background} weight="bold" style={sheetStyles.insertIcon} />
                    </TouchableOpacity>
                  </Animated.View>
                )}
              </ScrollView>
            </Animated.View>
          </View>
          </View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const sheetStyles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  dismissArea: {
    flex: 1,
  },
  sheet: {
    borderTopLeftRadius: Radius['2xl'],
    borderTopRightRadius: Radius['2xl'],
    ...Shadow.sheet,
  },
  content: {
    paddingHorizontal: Spacing['6'],
    paddingTop: Spacing[1],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['2'],
    marginBottom: Spacing['4'],
  },
  headerPad: {
    paddingHorizontal: Spacing['6'],
    paddingTop: Spacing[1],
  },
  headerTitle: {
    fontFamily: FontFamily.uiSemiBold,
    fontSize: FontSize.lg,
    flexShrink: 1,
    minWidth: 0,
    flex: 1,
  },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: Spacing['3.5'],
    paddingVertical: Spacing[2],
    minHeight: 48,
    marginBottom: Spacing['3'],
  },
  inputIcon: {
    marginRight: Spacing['2.5'],
  },
  input: {
    flex: 1,
    fontFamily: FontFamily.body,
    fontSize: FontSize.base,
    paddingVertical: 0,
  },
  pillSection: {
    marginBottom: Spacing['3'],
  },
  pillLabel: {
    ...Typography.cardMeta,
    marginBottom: Spacing['2'],
  },
  pillScroll: {
    flexGrow: 0,
  },
  pillRow: {
    gap: Spacing['2'],
  },
  pill: {
    paddingHorizontal: Spacing['3'],
    paddingVertical: Spacing['1.5'],
    borderRadius: Radius.sm,
    minHeight: 44,
    justifyContent: 'center',
  },
  pillText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.footnote,
    letterSpacing: Tracking.wide,
  },
  stateContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['2'],
    paddingVertical: Spacing['4'],
    justifyContent: 'center',
  },
  stateText: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.sm,
    flexShrink: 1,
  },
  previewCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    padding: Spacing['4'],
    marginBottom: Spacing['4'],
  },
  previewText: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.subhead,
    lineHeight: Leading[24],
    fontStyle: 'normal',
  },
  previewRef: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.footnote,
    marginTop: Spacing['2.5'],
    letterSpacing: Tracking.wide,
  },
  insertButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingVertical: Spacing['3.5'],
    borderRadius: Radius.md,
  },
  insertButtonText: {
    fontFamily: FontFamily.uiSemiBold,
    fontSize: FontSize.base,
    letterSpacing: Tracking.wide,
  },
  insertIcon: {
    marginLeft: Spacing['1.5'],
  },
});
