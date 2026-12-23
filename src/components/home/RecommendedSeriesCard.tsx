/**
 * Recommendation card shown when user has no active series.
 * Fetches a personalized recommendation from the backend and displays
 * theme, a short series descriptor, and quick-start CTA.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { View, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Animated, { FadeIn } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTheme } from '@/lib/theme';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { alpha } from '@/components/ui';
import { ArrowRightIcon, CaretRightIcon } from '@/components/icons';
import { PressScale } from '@/components/ui/PressScale';
import { THEME_CATEGORIES, type ThemeCategory } from '@/constants/devotional-types';
import { Button } from '@/components/ui/Button';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { FontFamily, FontSize, Leading, Tracking } from '@/constants/fonts';
import { IconSize, Spacing, PressOpacity } from '@/constants/spacing';
import { Radius } from '@/constants/radius';
import { Duration, Ease } from '@/constants/animations';
import { useUnfoldStore } from '@/lib/store';
import { PRIMARY_BACKEND_URL, getAuthHeaders } from '@/lib/api-config';
import { authenticatedFetch } from '@/lib/device-credential';
import { isQaToolsEnabled } from '@/lib/qa-tools';
import { getQaTodayProfileMarker } from '@/lib/qa-today-marker';
import { clearInitialGenerationRequestId } from '@/lib/initial-generation-request';
import { trackAutoTrialPickStartTapped } from '@/lib/auto-trial-telemetry';
import { getChurnedCreationGateAction } from '@/lib/creation-gate-policy';
import { mmkvStorage } from '@/lib/mmkv-storage';
import { cleanRecommendationReason } from '@/lib/recommendation-text';
import type { NextPick } from '@/lib/store';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { Glow } from '@/constants/shadows';

/** The fields the backend serves and a stored pick carries. */
interface RecommendationFields {
  theme: string;
  themeName: string;
  type: string;
  subject?: string;
  suggestedLength: 7 | 14;
}

interface Recommendation extends RecommendationFields {
  /** The card body, built once when the recommendation is created. */
  descriptor: string;
}

interface RecommendedSeriesCardProps {
  /** "completion" renders inside journey-complete, "empty" renders standalone */
  variant: 'completion' | 'empty';
  onChooseOther: () => void;
  /** Optional fallback rendered when the recommendation fetch fails */
  renderFallback?: () => ReactNode;
  gateCreation?: () => boolean;
  storedPick?: NextPick | null;
}

/** Fetched JSON is unchecked, so a theme name renders only when it is text. */
function displayThemeName(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

const PLAIN_FALLBACK_DESCRIPTOR = 'A new series — right where you are right now.';

/**
 * The card's body. The backend writes a new reason on each fetch, and a
 * stored pick carries its own line, so the body would change from one mount
 * to the next. The card shows this short descriptor from the
 * length and the theme instead. The theme name keeps its case, so a name
 * such as "Honest Before God" reads as written. The theme name is data, so
 * the sentence is cleaned too, and a constant covers a theme name the
 * cleaner refuses. The length is unchecked JSON as well, so a length other
 * than 7 or 14 gets the constant.
 */
function seriesDescriptor(suggestedLength: unknown, themeName: string) {
  if (suggestedLength !== 7 && suggestedLength !== 14) return PLAIN_FALLBACK_DESCRIPTOR;
  const theme = themeName.trim() ? themeName : 'this theme';
  return cleanRecommendationReason(`A ${suggestedLength}-day series on ${theme} — right where you are right now.`)
    ?? PLAIN_FALLBACK_DESCRIPTOR;
}

function withDescriptor(fields: RecommendationFields): Recommendation {
  return { ...fields, descriptor: seriesDescriptor(fields.suggestedLength, displayThemeName(fields.themeName)) };
}

function toRecommendation(pick: NextPick): Recommendation {
  return withDescriptor({
    theme: pick.theme,
    themeName: pick.themeName,
    type: pick.type,
    suggestedLength: pick.suggestedLength,
  });
}

function formatRecommendationType(type: string) {
  return type
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/** Themes that suit most seasons, in the order they are offered. */
const IDEA_ORDER: ThemeCategory[] = ['rest', 'trust', 'hope', 'presence', 'gratitude', 'courage'];
const IDEA_LENGTH = 7;

/** Two themes this reader has not had a series on yet, from Unfold's own list. */
function seriesIdeas(readThemes: (string | undefined)[]) {
  const unread = IDEA_ORDER.filter((id) => !readThemes.includes(id));
  const ids = unread.length >= 2 ? unread : IDEA_ORDER;
  return ids.slice(0, 2).flatMap((id) => THEME_CATEGORIES.find((theme) => theme.id === id) ?? []);
}

/**
 * Stands in for the recommendation on an empty Today when it can't load, so
 * the page still has something to begin. A tap starts the same way.
 */
function SeriesIdeas({ onStart }: { onStart: (fields: RecommendationFields) => void }) {
  const { colors } = useTheme();
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const ideas = useMemo(() => seriesIdeas(devotionals.map((d) => d.themeCategory)), [devotionals]);
  return (
    <View>
      <Text accessibilityRole="header" style={[styles.ideasTitle, { color: colors.textMuted }]}>Or start with one of these</Text>
      <View style={styles.ideas}>
        {ideas.map((theme) => (
          <PressScale
            key={theme.id}
            onPress={() => onStart({ theme: theme.id, themeName: theme.name, type: 'personal', suggestedLength: IDEA_LENGTH })}
            accessibilityRole="button"
            accessibilityLabel={`${theme.name}, ${IDEA_LENGTH} days. ${theme.description}`}
            accessibilityHint="Starts a new series on this theme"
          >
            <GlassSurface radius={Radius.xl} style={styles.idea}>
              <View style={styles.ideaCopy}>
                <Text style={[styles.ideaName, { color: colors.text }]}>{theme.name}</Text>
                <Text style={[styles.ideaDescription, { color: colors.textMuted }]}>{theme.description}</Text>
                <Text style={[styles.metaText, { color: colors.accent }]}>{IDEA_LENGTH} days</Text>
              </View>
              <CaretRightIcon size={IconSize.md} color={colors.textMuted} />
            </GlassSurface>
          </PressScale>
        ))}
      </View>
    </View>
  );
}

const QA_TODAY_PROFILE_MARKER = getQaTodayProfileMarker();

const QA_TODAY_RECOMMENDATION = withDescriptor({
  theme: 'discernment',
  themeName: 'A Quiet Strength',
  type: 'theme',
  suggestedLength: 7,
});

export function RecommendedSeriesCard({
  variant,
  onChooseOther,
  renderFallback,
  gateCreation = () => true,
  storedPick,
}: RecommendedSeriesCardProps) {
  const { colors } = useTheme();
  const premiumPolicy = usePremiumAccessPolicy();
  const { entering } = useAccessibleAnimation();
  const router = useRouter();
  const user = useUnfoldStore((s) => s.user);
  const updateUser = useUnfoldStore((s) => s.updateUser);
  const startingRef = useRef(false);

  useFocusEffect(useCallback(() => {
    startingRef.current = false;
  }, []));

  const storedRecommendation = useMemo(
    () => (storedPick ? toRecommendation(storedPick) : null),
    [storedPick],
  );

  const qaRecommendation = useMemo(() => (
    isQaToolsEnabled() && user?.aboutMe === QA_TODAY_PROFILE_MARKER
      ? QA_TODAY_RECOMMENDATION
      : null
  ), [user?.aboutMe]);

  const [recommendation, setRecommendation] = useState<Recommendation | null>(
    storedRecommendation ?? qaRecommendation,
  );
  const [loading, setLoading] = useState(!storedRecommendation && !qaRecommendation);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (storedRecommendation) {
      setRecommendation(storedRecommendation);
      setLoading(false);
      setError(false);
      return;
    }

    if (qaRecommendation) {
      setRecommendation(qaRecommendation);
      setLoading(false);
      setError(false);
      return;
    }

    let cancelled = false;

    async function fetchRecommendation() {
      try {
        const headers = await getAuthHeaders();
        const res = await authenticatedFetch(`${PRIMARY_BACKEND_URL}/api/recommendations/next-series`, { headers });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: RecommendationFields = await res.json();
        if (!cancelled) {
          setRecommendation(withDescriptor(data));
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setError(true);
          setLoading(false);
        }
      }
    }

    fetchRecommendation();
    return () => { cancelled = true; };
  }, [qaRecommendation, storedRecommendation]);

  const startStudy = (fields: RecommendationFields, isIdea = false) => {
    if (startingRef.current) return;
    startingRef.current = true;
    const allowed = gateCreation();
    if (storedPick !== undefined && !isIdea) {
      const gateAction = allowed
        ? 'allow'
        : getChurnedCreationGateAction({
          policy: premiumPolicy,
          hasSeenExclusiveOffer: mmkvStorage.getItem('@unfold_exclusive_offer_seen') === 'true',
        });
      trackAutoTrialPickStartTapped({
        gate_action: gateAction,
        pick_source: storedRecommendation ? 'stored' : 'fetched',
      });
    }
    if (!allowed) {
      startingRef.current = false;
      return;
    }
    clearInitialGenerationRequestId();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    updateUser({
      selectedTheme: fields.theme as any,
      selectedType: fields.type as any,
      selectedStudySubject: fields.subject,
      devotionalLength: fields.suggestedLength as any,
    });
    router.navigate({ pathname: '/life-update', params: { next: 'series' } });
  };

  if (error || (!loading && !recommendation)) {
    if (renderFallback) return <>{renderFallback()}</>;
    return variant === 'empty' ? <SeriesIdeas onStart={(fields) => startStudy(fields, true)} /> : null;
  }

  const isCompletion = variant === 'completion';
  // After a finished series, this link is the only other next step on Today,
  // so the completion card shows it while the recommendation loads too.
  const otherLabel = isCompletion ? 'Create your own series' : 'Choose another direction';
  const otherAction = (
    <TouchableOpacity
      activeOpacity={PressOpacity.default}
      onPress={onChooseOther}
      accessibilityRole="button"
      accessibilityLabel={isCompletion ? otherLabel : 'Choose a different devotional direction'}
      accessibilityHint="Opens the new series setup instead of this recommendation"
      style={styles.secondaryAction}
    >
      <Text style={[styles.secondaryText, { color: colors.textMuted }]}>{otherLabel}</Text>
    </TouchableOpacity>
  );

  if (loading) {
    return (
      <Animated.View entering={entering(FadeIn.duration(Duration.normal).easing(Ease.out))}>
        <GlassSurface
          radius={Radius.xl}
          style={[
            styles.card,
            styles.loadingCard,
            { shadowColor: colors.accent },
          ]}
        >
          <View accessible accessibilityRole="progressbar" accessibilityLabel="Finding a recommended devotional series">
            <Text accessibilityRole="header" style={[styles.loadingTitle, { color: colors.text }]}>Finding your next thread.</Text>
            <Text style={[styles.loadingCopy, { color: colors.textMuted }]}>Unfold is matching a devotional to your story and rhythm.</Text>

            <View style={styles.loadingMetaRow}>
              {[0, 1].map((index) => (
                <View
                  key={index}
                  style={[
                    styles.loadingPill,
                    {
                      backgroundColor: alpha(colors.accent, index === 0 ? 0.12 : 0.075),
                      borderColor: alpha(colors.accent, index === 0 ? 0.2 : 0.12),
                    },
                  ]}
                />
              ))}
            </View>
          </View>

          <ActivityIndicator
            color={colors.accent}
            size="small"
            style={styles.loadingSpinner}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
          {isCompletion ? otherAction : null}
        </GlassSurface>
      </Animated.View>
    );
  }

  // 'theme' is the backend recommendation-kind discriminator, not a display value —
  // the actual theme name is already the card headline, so the chip would render
  // the bare word 'Theme' with no value attached.
  const typeLabel = recommendation!.type === 'theme' ? null : formatRecommendationType(recommendation!.type);
  // A free reader's tap opens the paywall or the offer, so the label says so.
  // Only on `denied`: a paying reader must not see it while policy is `unknown`.
  const opensPremium = premiumPolicy === 'denied';
  const actionLabel = isCompletion
    ? (opensPremium ? 'Unlock the Next Study' : 'Begin the Next Study')
    : (opensPremium ? 'Unlock This Study' : 'Start This Study');
  const themeName = displayThemeName(recommendation!.themeName);

  return (
    <Animated.View entering={entering(FadeIn.duration(Duration.normal).easing(Ease.out))}>
      <GlassSurface
        radius={Radius.xl}
        style={[
          styles.card,
          { shadowColor: colors.accent },
        ]}
      >
        <View style={styles.contentColumn}>
          <Text accessibilityRole="header" style={[styles.themeName, { color: colors.text }]}>
            {themeName}
          </Text>

          <Text style={[styles.descriptor, { color: colors.textMuted }]}>
            {recommendation!.descriptor}
          </Text>

          <View style={styles.metaRow}>
            <View style={[styles.metaPill, { backgroundColor: alpha(colors.accent, 0.1), borderColor: alpha(colors.accent, 0.18) }]}>
              <Text style={[styles.metaText, { color: colors.accent }]}>{recommendation!.suggestedLength} days</Text>
            </View>
            {typeLabel != null && (
              <View style={[styles.metaPill, { backgroundColor: alpha(colors.text, 0.045), borderColor: alpha(colors.text, 0.08) }]}>
                <Text style={[styles.metaText, { color: colors.textMuted }]}>{typeLabel}</Text>
              </View>
            )}
          </View>

          <Button
            variant="soft"
            size="lg"
            fullWidth
            haptic={false}
            label={actionLabel}
            icon={<ArrowRightIcon />}
            iconPosition="right"
            onPress={() => startStudy(recommendation!)}
            accessibilityLabel={`${actionLabel}: ${themeName}`}
            accessibilityHint={opensPremium
              ? 'Shows Premium options for this recommended devotional series'
              : 'Starts generation for this recommended devotional series'}
          />

          {otherAction}
        </View>
      </GlassSurface>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: Spacing['6'],
    position: 'relative',
    ...Glow.card,
  },
  loadingCard: {
    minHeight: 214,
  },
  contentColumn: {
    zIndex: 2,
  },
  loadingTitle: {
    width: '100%',
    fontFamily: FontFamily.display,
    fontSize: FontSize['2xl'],
    lineHeight: Leading[30],
    letterSpacing: Tracking.snug,
    marginBottom: Spacing['2'],
  },
  loadingCopy: {
    width: '100%',
    fontFamily: FontFamily.body,
    fontSize: FontSize.sm,
    lineHeight: Leading[22],
    marginBottom: Spacing['5'],
  },
  loadingMetaRow: {
    flexDirection: 'row',
    gap: Spacing['2'],
  },
  loadingPill: {
    width: 74,
    height: 28,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  loadingSpinner: {
    position: 'absolute',
    right: Spacing['6'],
    bottom: Spacing['6'],
  },
  themeName: {
    width: '100%',
    fontFamily: FontFamily.display,
    fontSize: FontSize.headline,
    lineHeight: Leading[36],
    letterSpacing: Tracking.snug,
    marginBottom: Spacing['3'],
  },
  descriptor: {
    width: '100%',
    fontFamily: FontFamily.body,
    fontSize: FontSize.subhead,
    lineHeight: Leading[24],
    marginBottom: Spacing['5'],
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing['2'],
    marginBottom: Spacing['6'],
  },
  metaPill: {
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingVertical: Spacing['1.5'],
    paddingHorizontal: Spacing['3'],
  },
  metaText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.xs,
    lineHeight: Leading[16],
    letterSpacing: Tracking.wider,
  },
  ideasTitle: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.sm,
    marginBottom: Spacing['3'],
  },
  ideas: { gap: Spacing['3'] },
  idea: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['3'],
    padding: Spacing['5'],
  },
  ideaCopy: { flex: 1, gap: Spacing['1.5'] },
  ideaName: {
    fontFamily: FontFamily.display,
    fontSize: FontSize['2xl'],
    lineHeight: Leading[30],
    letterSpacing: Tracking.snug,
  },
  ideaDescription: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.sm,
    lineHeight: Leading[22],
  },
  secondaryAction: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    marginTop: Spacing['1'],
    paddingHorizontal: Spacing['1'],
  },
  secondaryText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.footnote,
    lineHeight: Leading[18],
  },
});
