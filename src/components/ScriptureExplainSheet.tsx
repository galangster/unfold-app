import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Animated, { FadeIn, FadeInDown, FadeOut, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WarningCircleIcon, XIcon } from '@/components/icons';

import { Duration, Ease } from '@/constants/animations';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { alpha } from '@/components/ui';
import { Button } from '@/components/ui/Button';
import { SheetHandle } from '@/components/ui/SheetHandle';
import { AnalyticsEvents, logEvent } from '@/lib/analytics';
import { useUnfoldStore } from '@/lib/store';
import { resolveCompanionDisplayName } from '@/lib/support-clarity';
import { useReadingFont } from '@/lib/useReadingFont';
import type { AskedPassage } from '@/lib/ask-companion';
import { useTheme } from '@/lib/theme';
import { useLatestRequest } from '@/hooks/useLatestRequest';
import {
  fetchScriptureExplanation,
  type ScriptureExplainApiErrorCode,
  type ScriptureExplainDevotionalContext,
  type ScriptureExplainSource,
  type ScriptureExplanationResponse,
} from '@/lib/scripture-explain-api';
import { Fixed } from '@/constants/colors';

interface ScriptureExplainSheetProps {
  visible: boolean;
  onClose: () => void;
  reference: string;
  passageText: string;
  translation: string;
  source: ScriptureExplainSource;
  devotionalContext?: ScriptureExplainDevotionalContext;
  /** Takes the passage to the companion. Left out where the reader is already in the chat. */
  onAsk?: (passage: AskedPassage) => void;
}

type ExplainStatus = 'idle' | 'loading' | 'success' | 'error';

function countSelectedVerses(reference: string): number {
  const normalized = reference.replace(/[–—]/g, '-');
  const match = normalized.match(/:(\d+)\s*-\s*(\d+)\b/);
  if (!match) return 1;

  const start = Number.parseInt(match[1], 10);
  const end = Number.parseInt(match[2], 10);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 1;

  return end - start + 1;
}

function getErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    const maybeCode = (error as { code?: unknown }).code;
    if (typeof maybeCode === 'string' && maybeCode.length > 0) return maybeCode;
  }
  return 'SCRIPTURE_EXPLAIN_UNAVAILABLE';
}

function buildAnalyticsParams({
  source,
  translation,
  verseCount,
  hasDevotionalContext,
  errorCode,
}: {
  source: ScriptureExplainSource;
  translation: string;
  verseCount: number;
  hasDevotionalContext: boolean;
  errorCode?: string;
}) {
  return {
    source,
    translation: translation.trim().toUpperCase() || 'BSB',
    verse_count: verseCount,
    has_devotional_context: hasDevotionalContext,
    ...(errorCode ? { error_code: errorCode } : {}),
  };
}

function explanationParagraphs(response: ScriptureExplanationResponse): string[] {
  return [
    response.explanation.plainMeaning,
    response.explanation.contextNote,
    response.explanation.personalConnection,
  ].filter((part): part is string => Boolean(part && part.trim().length > 0));
}

export function ScriptureExplainSheet({
  visible,
  onClose,
  reference,
  passageText,
  translation,
  source,
  devotionalContext,
  onAsk,
}: ScriptureExplainSheetProps) {
  const { colors } = useTheme();
  const readingFont = useReadingFont();
  const insets = useSafeAreaInsets();
  const companionName = useUnfoldStore((state) => resolveCompanionDisplayName(state.user?.companionName, state.companionName));
  const reducedMotion = useReducedMotion();
  const [status, setStatus] = useState<ExplainStatus>('idle');
  const [response, setResponse] = useState<ScriptureExplanationResponse | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const verseCount = useMemo(() => countSelectedVerses(reference), [reference]);
  const hasDevotionalContext = Boolean(devotionalContext && Object.keys(devotionalContext).length > 0);

  const analyticsParams = useMemo(
    () => buildAnalyticsParams({
      source,
      translation,
      verseCount,
      hasDevotionalContext,
    }),
    [hasDevotionalContext, source, translation, verseCount],
  );

  // Only the latest open/retry may write state, so a slow explanation for a
  // previous passage cannot land under the current one.
  const request = useLatestRequest();

  const loadExplanation = useCallback(async () => {
    if (!visible) return;
    const isCurrent = request.begin();

    const trimmedReference = reference.trim();
    const trimmedPassageText = passageText.trim();
    const normalizedTranslation = translation.trim().toUpperCase() || 'BSB';

    setResponse(null);
    setErrorCode(null);

    if (!trimmedReference || !trimmedPassageText) {
      setStatus('error');
      setErrorCode('SCRIPTURE_EXPLAIN_INVALID_INPUT');
      void logEvent(AnalyticsEvents.SCRIPTURE_EXPLAIN_ERROR, {
        ...analyticsParams,
        error_code: 'SCRIPTURE_EXPLAIN_INVALID_INPUT',
      });
      return;
    }

    setStatus('loading');
    void logEvent(AnalyticsEvents.SCRIPTURE_EXPLAIN_OPENED, analyticsParams);

    try {
      const result = await fetchScriptureExplanation({
        reference: trimmedReference,
        passageText: trimmedPassageText,
        translation: normalizedTranslation,
        source,
        ...(devotionalContext ? { devotionalContext } : {}),
      });

      if (!isCurrent()) return;
      setResponse(result);
      setStatus('success');
      void logEvent(AnalyticsEvents.SCRIPTURE_EXPLAIN_COMPLETED, analyticsParams);
    } catch (error) {
      if (!isCurrent()) return;
      const code = getErrorCode(error) as ScriptureExplainApiErrorCode;
      setErrorCode(code);
      setStatus('error');
      void logEvent(AnalyticsEvents.SCRIPTURE_EXPLAIN_ERROR, {
        ...analyticsParams,
        error_code: code,
      });
    }
  }, [analyticsParams, devotionalContext, passageText, reference, request, source, translation, visible]);

  useEffect(() => {
    if (!visible) {
      setStatus('idle');
      setResponse(null);
      setErrorCode(null);
      return;
    }

    void loadExplanation();
    // A passage change or close supersedes the request in flight.
    return request.invalidate;
  }, [loadExplanation, request, visible]);

  if (!visible) return null;

  const displayTranslation = (response?.translation ?? translation.trim().toUpperCase()) || 'BSB';
  const showRetry = status === 'error' && errorCode !== 'SCRIPTURE_EXPLAIN_INVALID_INPUT';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <TouchableOpacity activeOpacity={PressOpacity.none} onPress={onClose} style={styles.backdrop} />

        <Animated.View
          entering={reducedMotion ? undefined : FadeInDown.duration(Duration.normal).easing(Ease.out)}
          exiting={reducedMotion ? undefined : FadeOut.duration(Duration.fast).easing(Ease.out)}
          style={[
            styles.sheet,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
            },
          ]}
        >
          <SheetHandle />

          <View style={styles.header}>
            <View style={styles.headerTextGroup}>
              <View style={styles.referenceRow}>
                <Text style={[styles.reference, { color: colors.text }]} numberOfLines={1}>
                  {response?.reference ?? reference}
                </Text>
                <View style={[styles.translationPill, { backgroundColor: alpha(colors.accent, 0.10) }]}>
                  <Text style={[styles.translationPillText, { color: colors.accent }]}>
                    {displayTranslation}
                  </Text>
                </View>
              </View>
            </View>

            <TouchableOpacity
              activeOpacity={PressOpacity.default}
              onPress={onClose}
              style={styles.iconButton}
              accessibilityLabel="Close scripture explanation"
              accessibilityRole="button"
            >
              <XIcon size={IconSize.lg} color={colors.textMuted} weight="light" />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            bounces
          >
            <View
              style={[
                styles.scriptureBlock,
                {
                  borderTopColor: alpha(colors.accent, 0.18),
                  borderBottomColor: alpha(colors.accent, 0.10),
                },
              ]}
            >
              <Text style={[styles.scriptureText, { fontFamily: readingFont.body, color: colors.text }]} numberOfLines={6}>
                {passageText.trim() || 'Select a verse first.'}
              </Text>
            </View>

            {status === 'loading' && (
              <View style={styles.loadingWrap}>
                <ActivityIndicator size="small" color={colors.accent} />
                <Text style={[styles.loadingText, { color: colors.textMuted }]}>Reading the passage...</Text>
              </View>
            )}

            {status === 'success' && response && (
              <Animated.View
                entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
                style={styles.explanationWrap}
              >
                <View style={styles.explanationBody}>
                  {explanationParagraphs(response).map((paragraph, index) => (
                    <Text
                      key={`${index}-${paragraph.slice(0, 12)}`}
                      style={[styles.explanationText, { color: colors.text }]}
                    >
                      {paragraph}
                    </Text>
                  ))}
                </View>

                {response.explanation.reflectionPrompt ? (
                  <View
                    style={[
                      styles.carryNote,
                      {
                        borderTopColor: alpha(colors.accent, 0.18),
                      },
                    ]}
                  >
                    <Text style={[styles.promptText, { color: colors.text }]}>
                      {response.explanation.reflectionPrompt}
                    </Text>
                  </View>
                ) : null}
              </Animated.View>
            )}

            {status === 'error' && (
              <View style={styles.errorWrap}>
                <WarningCircleIcon size={IconSize['2xl']} color={colors.accent} weight="light" />
                <Text style={[styles.errorText, { color: colors.text }]}>
                  {errorCode === 'SCRIPTURE_EXPLAIN_INVALID_INPUT'
                    ? 'Select a verse first.'
                    : "This didn't load. Try again in a moment."}
                </Text>
                {showRetry ? (
                  <TouchableOpacity
                    activeOpacity={PressOpacity.default}
                    onPress={loadExplanation}
                    style={[styles.retryButton, { backgroundColor: alpha(colors.accent, 0.10) }]}
                    accessibilityLabel="Retry scripture explanation"
                    accessibilityRole="button"
                  >
                    <Text style={[styles.retryText, { color: colors.accent }]}>Try again</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            )}
          </ScrollView>

          {/* Always in reach: a reader with a question need not wait for the
              explanation, and has somewhere to go when it does not load. */}
          {onAsk && reference.trim() ? (
            <View style={[styles.ask, { borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, Spacing['4']) }]}>
              <Button
                variant="secondary"
                fullWidth
                label={`Ask ${companionName ?? 'your companion'} about this`}
                accessibilityHint="Starts a new chat with this passage"
                testID="scripture-explain-ask"
                onPress={() => onAsk({ reference: reference.trim(), text: passageText, translation: displayTranslation })}
              />
            </View>
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: Fixed.scrim,
  },
  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: Radius['2xl'],
    borderTopRightRadius: Radius['2xl'],
    borderWidth: StyleSheet.hairlineWidth,
    maxHeight: '84%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing['5'],
    paddingTop: Spacing['2'],
    paddingBottom: Spacing['4'],
  },
  headerTextGroup: {
    flex: 1,
  },
  referenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['2'],
  },
  reference: {
    flexShrink: 1,
    fontFamily: FontFamily.display,
    fontSize: FontSize.xl,
    lineHeight: Leading[26],
  },
  translationPill: {
    paddingHorizontal: Spacing[2],
    paddingVertical: Spacing[1],
    borderRadius: Radius.md,
  },
  translationPillText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.xs,
    letterSpacing: 0,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: Spacing['3'],
  },
  scroll: {
    flexShrink: 1,
    paddingHorizontal: Spacing['5'],
  },
  scrollContent: {
    paddingBottom: Spacing['12'],
    gap: Spacing['6'],
  },
  scriptureBlock: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing['1'],
    paddingVertical: Spacing['5'],
  },
  scriptureText: {
    fontSize: FontSize.lg,
    lineHeight: Leading[28],
  },
  ask: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing['5'],
    paddingTop: Spacing['4'],
  },
  loadingWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing['8'],
    gap: Spacing['3'],
  },
  loadingText: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.sm,
  },
  explanationWrap: {
    gap: Spacing['4'],
  },
  explanationBody: {
    gap: Spacing['4'],
  },
  explanationText: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.base,
    lineHeight: Leading[26],
  },
  carryNote: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing['1'],
    paddingTop: Spacing['4'],
    gap: Spacing['2'],
    marginTop: Spacing['2'],
  },
  promptText: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.base,
    lineHeight: Leading[24],
  },
  errorWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing['8'],
    gap: Spacing['3'],
  },
  errorText: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.sm,
    lineHeight: Leading[22],
    textAlign: 'center',
  },
  retryButton: {
    borderRadius: Radius.md,
    paddingHorizontal: Spacing['4'],
    paddingVertical: Spacing['3'],
  },
  retryText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.sm,
  },
});
