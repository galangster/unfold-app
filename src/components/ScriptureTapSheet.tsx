import { useState, useEffect, useCallback, useMemo } from 'react';
import { View, TouchableOpacity, ActivityIndicator, Modal, ScrollView, StyleSheet } from 'react-native';
import { useSheetPlacement } from '@/hooks/useSheetPlacement';
import { AppText as Text } from '@/components/ui/AppText';
import { GestureHandlerRootView, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { XIcon, BookmarkSimpleIcon, CopyIcon, CheckIcon, BookOpenIcon, ArrowRightIcon } from '@/components/icons';
import { FontFamily, FontSize, Tracking, Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { useCopyConfirmation } from '@/hooks/useCopyConfirmation';
import { useTheme } from '@/lib/theme';
import { useReadingFont } from '@/lib/useReadingFont';
import { alpha } from '@/components/ui';
import { Button } from '@/components/ui/Button';
import { SheetHandle } from '@/components/ui/SheetHandle';
import { useSheetDrag, useSheetMotion } from '@/components/ui/useSheetMotion';
import { SheetScrim } from '@/components/ui/SheetScrim';
import { useUnfoldStore } from '@/lib/store';
import { fetchVerse, fetchCitationLocal, type VerseResult } from '@/lib/bible-api';
import { MAX_SHEET_CHAPTERS, parseCitationSpans } from '@/lib/bible-constants';
import type { AskedPassage } from '@/lib/ask-companion';
import { ScriptureExplainSheet } from '@/components/ScriptureExplainSheet';
import { PressScale } from '@/components/ui/PressScale';
import { elevated } from '@/constants/shadows';
import { canonicalizeScriptureReference, findBookmarkByIdentity } from '@/lib/bookmark-identity';

export interface SavedScripturePassage {
  text: string;
  translation?: string;
}

interface ScriptureTapSheetProps {
  visible: boolean;
  onClose: () => void;
  reference: string;
  devotionalId?: string;
  dayNumber?: number;
  dayTitle?: string;
  devotionalTitle?: string;
  savedPassage?: SavedScripturePassage;
  /** Takes the passage to the companion, from under its explanation. */
  onAsk?: (passage: AskedPassage) => void;
}


/** Where a citation opens in the Bible reader: at its first verse. */
function parseReferenceForNav(reference: string): { bookId: number; chapter: number; verse: number } | null {
  const start = parseCitationSpans(reference)?.[0];
  if (!start) return null;
  return { bookId: start.bookId, chapter: start.chapter, verse: start.verse ?? 1 };
}

/** "Genesis 37-50" is a sitting's reading, not something to fit in a sheet. */
function isTooLongForSheet(reference: string): boolean {
  const spans = parseCitationSpans(reference);
  return spans !== null && spans[spans.length - 1].chapter - spans[0].chapter >= MAX_SHEET_CHAPTERS;
}

export function ScriptureTapSheet({
  visible,
  onClose,
  reference,
  devotionalId,
  dayNumber,
  dayTitle,
  devotionalTitle,
  savedPassage,
  onAsk,
}: ScriptureTapSheetProps) {
  const { colors, isDark } = useTheme();
  const readingFont = useReadingFont();
  const reducedMotion = useReducedMotion();
  const placement = useSheetPlacement();
  const router = useRouter();
  const addBookmark = useUnfoldStore((s) => s.addBookmark);
  const removeBookmark = useUnfoldStore((s) => s.removeBookmark);
  const bookmarks = useUnfoldStore((s) => s.bookmarks);
  const readerTranslation = useUnfoldStore((s) => s.bibleReaderSettings.translation);

  const [loadedVerse, setLoadedVerse] = useState<{
    result: VerseResult;
    requestedReference: string;
    requestedTranslation: string;
    source: 'fetch' | 'saved';
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const { copied, copy, reset: resetCopied } = useCopyConfirmation();
  const [showExplainSheet, setShowExplainSheet] = useState(false);

  const verse = useMemo(() => {
    if (!loadedVerse) return null;
    if (
      canonicalizeScriptureReference(loadedVerse.requestedReference)
      !== canonicalizeScriptureReference(reference)
    ) return null;
    if (loadedVerse.source === 'saved') return loadedVerse.result;
    if (loadedVerse.requestedTranslation !== readerTranslation.toUpperCase()) return null;
    return loadedVerse.result;
  }, [loadedVerse, readerTranslation, reference]);

  const existingBookmark = devotionalId && dayNumber
    ? findBookmarkByIdentity(bookmarks, {
        devotionalId,
        dayNumber,
        kind: 'scripture',
        key: reference,
      })
    : undefined;
  const alreadyBookmarked = Boolean(existingBookmark);

  const canNavigate = parseReferenceForNav(reference) !== null;
  // Out of the way while the explanation is up, then back.
  const motion = useSheetMotion({ visible: visible && !showExplainSheet, reducedMotion });
  const { slideOut, sheetMotionStyle } = motion;
  const dismiss = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    slideOut(onClose);
  }, [onClose, slideOut]);
  const panGesture = useSheetDrag(motion, dismiss, { verticalOnly: true });

  useEffect(() => {
    setLoadedVerse(null);
    // Also when the sheet hides: it stays mounted, and a copy that lands
    // after that must not confirm or announce.
    resetCopied();
    if (visible && reference) {
      setShowExplainSheet(false);
      const translation = readerTranslation;
      if (savedPassage) {
        setLoading(false);
        setLoadedVerse({
          result: {
            reference,
            text: savedPassage.text,
            translation: savedPassage.translation ?? '',
          },
          requestedReference: reference,
          requestedTranslation: translation.toUpperCase(),
          source: 'saved',
        });
        return;
      }
      if (isTooLongForSheet(reference)) {
        setLoading(false);
        return;
      }
      setLoading(true);
      const fetchFn = ['BSB', 'KJV'].includes(translation.toUpperCase())
        ? () => fetchCitationLocal(reference, translation.toUpperCase() as 'BSB' | 'KJV')
            .then((local) => local ?? fetchVerse(reference, 'web'))
        : () => fetchVerse(reference, ['web', 'kjv'].includes(translation.toLowerCase()) ? translation.toLowerCase() : 'web');
      // A reference change or close re-runs this effect; the previous fetch
      // must not write its verse (or clear loading) under the new reference.
      let cancelled = false;
      fetchFn()
        .then((result) => {
          if (cancelled) return;
          if (!result) {
            setLoadedVerse(null);
            return;
          }
          setLoadedVerse({
            result,
            requestedReference: reference,
            requestedTranslation: translation.toUpperCase(),
            source: 'fetch',
          });
        })
        .catch(() => {
          if (!cancelled) setLoadedVerse(null);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }
  }, [visible, reference, readerTranslation, savedPassage, resetCopied, attempt]);

  const handleCopy = () => {
    if (!verse) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const translationLabel = verse.translation ? ` (${verse.translation.toUpperCase()})` : '';
    void copy(`${verse.text}\n— ${verse.reference}${translationLabel}`);
  };

  const handleBookmark = () => {
    if (!devotionalId || !dayNumber || !verse) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (existingBookmark) {
      removeBookmark(existingBookmark.id);
      return;
    }
    addBookmark({
      devotionalId,
      devotionalTitle: devotionalTitle ?? '',
      dayNumber,
      dayTitle: dayTitle ?? '',
      kind: 'scripture',
      key: reference,
      scriptureReference: reference,
      scriptureText: verse.text,
      translation: verse.translation.toUpperCase(),
    });
  };

  const handleReadInBible = () => {
    const nav = parseReferenceForNav(reference);
    if (!nav) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onClose();
    setTimeout(() => {
      router.push(`/(tabs)/(bible)/reader?bookId=${nav.bookId}&chapter=${nav.chapter}&verse=${nav.verse}`);
    }, 200);
  };

  const handleExplain = () => {
    if (!verse) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    slideOut(() => setShowExplainSheet(true));
  };

  if (!visible) return null;

  // Also offered when the passage itself can't be shown here.
  const readInBible = canNavigate ? (
    <PressScale
      activeOpacity={PressOpacity.default}
      onPress={handleReadInBible}
      accessibilityRole="button"
      style={[s.readCta, { backgroundColor: alpha(colors.accent, 0.07) }]}
    >
      <BookOpenIcon size={IconSize.md} color={colors.accent} weight="light" />
      <Text style={[s.readCtaText, { color: colors.accent }]}>
        Read in Bible
      </Text>
      <ArrowRightIcon size={IconSize.sm} color={colors.accent} weight="bold" style={{ marginLeft: 'auto' }} />
    </PressScale>
  ) : null;

  return (
    <>
    <Modal
      visible={visible && !showExplainSheet}
      transparent
      animationType="none"
      onRequestClose={dismiss}
    >
      <GestureHandlerRootView style={s.container}>
        <SheetScrim motion={motion} />
        <TouchableOpacity accessible={false} activeOpacity={PressOpacity.none} onPress={dismiss} style={StyleSheet.absoluteFill} />

        <View
          style={[s.sheetShell, placement]}
          accessibilityViewIsModal
          onAccessibilityEscape={dismiss}
          pointerEvents="box-none"
        >
          <Animated.View onLayout={motion.onSheetLayout} style={[s.sheet, elevated('sheet', isDark), sheetMotionStyle, { backgroundColor: colors.backgroundElevated }]}>
          <GestureDetector gesture={panGesture}>
            <View testID="scripture-sheet-swipe-dismiss-region" style={s.dragRegion}>
              <SheetHandle />

              {/* Header row: reference + translation + actions + close */}
              <View style={s.header}>
                <View style={s.headerLeft}>
                  <Text accessibilityRole="header" style={[s.reference, { color: colors.text }]} numberOfLines={1}>
                    {reference}
                  </Text>
                  {verse?.translation && (
                    <View style={[s.translationPill, { backgroundColor: alpha(colors.accent, 0.10) }]}>
                      <Text style={[s.translationPillText, { color: colors.accent }]}>
                        {verse.translation.toUpperCase()}
                      </Text>
                    </View>
                  )}
                </View>

                <View style={s.headerActions}>
                  {/* Copy */}
                  {verse && (
                    <PressScale
                      activeOpacity={PressOpacity.default}
                      onPress={handleCopy}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      style={[s.iconBtn, { backgroundColor: copied ? alpha(colors.accent, 0.10) : 'transparent' }]}
                      accessibilityRole="button"
                      accessibilityLabel="Copy verse text"
                    >
                      {copied ? (
                        <CheckIcon size={IconSize.md} color={colors.accent} weight="bold" />
                      ) : (
                        <CopyIcon size={IconSize.md} color={colors.textMuted} weight="light" />
                      )}
                    </PressScale>
                  )}

                  {/* Bookmark */}
                  {verse && devotionalId && dayNumber && (
                    <PressScale
                      activeOpacity={PressOpacity.default}
                      onPress={handleBookmark}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      style={[s.saveBtn, { backgroundColor: alreadyBookmarked ? alpha(colors.accent, 0.10) : 'transparent' }]}
                      accessibilityRole="button"
                      accessibilityLabel={alreadyBookmarked ? `Remove ${reference} from saved` : `Save ${reference}`}
                      accessibilityState={{ selected: alreadyBookmarked }}
                    >
                      <BookmarkSimpleIcon
                        size={IconSize.md}
                        color={alreadyBookmarked ? colors.accent : colors.textMuted}
                        weight={alreadyBookmarked ? 'fill' : 'light'}
                      />
                      <Text style={[s.saveLabel, { color: alreadyBookmarked ? colors.accent : colors.textMuted }]}>
                        {alreadyBookmarked ? 'Saved' : 'Save'}
                      </Text>
                    </PressScale>
                  )}

                  {/* Close */}
                  <PressScale
                    activeOpacity={PressOpacity.default}
                    onPress={dismiss}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    style={s.iconBtn}
                    accessibilityLabel="Close scripture view"
                    accessibilityRole="button"
                  >
                    <XIcon size={IconSize.lg} color={colors.textSubtle} weight="light" />
                  </PressScale>
                </View>
              </View>
            </View>
          </GestureDetector>

          {/* Scrollable content */}
          <ScrollView
            style={s.scroll}
            contentContainerStyle={s.scrollContent}
            showsVerticalScrollIndicator={false}
            bounces
          >
            {loading ? (
              <View style={s.loadingWrap}>
                <ActivityIndicator size="small" color={colors.accent} />
              </View>
            ) : verse ? (
              <>
                {/* Verse text — quiet editorial frame, no automatic explanation */}
                <View
                  style={[
                    s.verseBlock,
                    {
                      borderTopColor: alpha(colors.accent, 0.18),
                      borderBottomColor: alpha(colors.accent, 0.10),
                    },
                  ]}
                >
                  <Text style={[s.verseText, { fontFamily: readingFont.body, color: colors.text }]}>
                    {verse.text}
                  </Text>
                </View>

                {/* Explain — explicit opt-in, no hidden AI call on sheet open */}
                <PressScale
                  activeOpacity={PressOpacity.default}
                  onPress={handleExplain}
                  style={[s.explainCta, { backgroundColor: colors.inputBackground, borderColor: alpha(colors.accent, 0.16) }]}
                  accessibilityLabel="Explain this passage"
                  accessibilityRole="button"
                >
                  <BookOpenIcon size={IconSize.md} color={colors.accent} weight="light" />
                  <View style={s.explainCtaTextGroup}>
                    <Text style={[s.explainCtaText, { color: colors.text }]}>Explain this passage</Text>
                    <Text style={[s.explainCtaSubtext, { color: colors.textMuted }]}>Meaning, context, and a prompt for prayer</Text>
                  </View>
                  <ArrowRightIcon size={IconSize.sm} color={colors.accent} weight="bold" style={{ marginLeft: 'auto' }} />
                </PressScale>

                {readInBible}
              </>
            ) : isTooLongForSheet(reference) ? (
              <View style={s.errorWrap}>
                <Text style={[s.errorText, { color: colors.textMuted }]}>
                  This is a longer passage. Open it in the Bible.
                </Text>
                {readInBible}
              </View>
            ) : (
              <View style={s.errorWrap}>
                <Text accessibilityRole="alert" style={[s.errorText, { color: colors.textMuted }]}>
                  Couldn't load this passage. Check your connection and try again.
                </Text>
                <Button
                  variant="secondary"
                  size="sm"
                  shape="pill"
                  label="Try again"
                  onPress={() => setAttempt((count) => count + 1)}
                />
                {readInBible}
              </View>
            )}
          </ScrollView>
        </Animated.View>
        </View>
      </GestureHandlerRootView>
    </Modal>
    {verse && (
      <ScriptureExplainSheet
        visible={showExplainSheet}
        onClose={() => setShowExplainSheet(false)}
        reference={verse.reference}
        passageText={verse.text}
        translation={verse.translation.toUpperCase()}
        source="devotional-scripture-sheet"
        devotionalContext={{
          ...(devotionalId ? { devotionalId } : {}),
          ...(devotionalTitle ? { devotionalTitle } : {}),
          ...(dayNumber ? { dayNumber } : {}),
          ...(dayTitle ? { dayTitle } : {}),
        }}
        onAsk={onAsk && ((asked) => {
          setShowExplainSheet(false);
          onClose();
          onAsk(asked);
        })}
      />
    )}
    </>
  );
}

const s = StyleSheet.create({
  container: {
    flex: 1,
  },
  sheetShell: {
    position: 'absolute',
    bottom: 0,
    maxHeight: '65%',
  },
  sheet: {
    borderTopLeftRadius: Radius['2xl'],
    borderTopRightRadius: Radius['2xl'],
  },

  // ─── Handle ─────────────────────────────────────
  dragRegion: {
    width: '100%',
  },
  // ─── Header ─────────────────────────────────────
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing['6'],
    paddingTop: Spacing['2'],
    paddingBottom: Spacing['3.5'],
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['2'],
  },
  reference: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.xl,
    lineHeight: Leading[28],
    flexShrink: 1,
  },
  translationPill: {
    paddingHorizontal: Spacing[2],
    paddingVertical: Spacing['0.5'],
    borderRadius: Radius.tag,
  },
  translationPillText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.micro,
    letterSpacing: Tracking.wider,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    marginLeft: Spacing['2'],
    // The cross lines up with the text margin, not the edge of its button.
    marginRight: -Spacing['1.5'],
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtn: {
    minWidth: 64,
    height: 44,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing['2'],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing['1.5'],
  },
  saveLabel: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.xs,
  },

  // ─── Scroll ─────────────────────────────────────
  scroll: {
    paddingHorizontal: Spacing['6'],
  },
  scrollContent: {
    paddingBottom: Spacing['12'],
  },
  loadingWrap: {
    alignItems: 'center',
    paddingVertical: Spacing['10'],
  },

  // ─── Verse ──────────────────────────────────────
  verseBlock: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing['1'],
    paddingVertical: Spacing['5'],
    marginBottom: Spacing['5'],
  },
  verseText: {
    fontSize: FontSize.lg,
    lineHeight: Leading[28],
  },

  // ─── Explain CTA ─────────────────────────────────
  explainCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['2.5'],
    paddingVertical: Spacing['3.5'],
    paddingHorizontal: Spacing['4'],
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: Spacing['3'],
  },
  explainCtaTextGroup: {
    flex: 1,
    gap: Spacing['0.5'],
  },
  explainCtaText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.sm,
  },
  explainCtaSubtext: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs,
  },

  // ─── Read CTA ───────────────────────────────────
  readCta: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['2.5'],
    paddingVertical: Spacing['3.5'],
    paddingHorizontal: Spacing['4'],
    borderRadius: Radius.md,
  },
  readCtaText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.sm,
  },

  // ─── Error ──────────────────────────────────────
  errorText: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.subhead,
    lineHeight: Leading[22],
    textAlign: 'center',
  },
  errorWrap: {
    alignItems: 'center',
    gap: Spacing[4],
    paddingVertical: Spacing[8],
  },
});
