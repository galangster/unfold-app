import { useCallback } from 'react';
import { View, ScrollView, TouchableOpacity, type TextProps } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import {
  CaretLeftIcon,
  CheckCircleIcon,
} from '@/components/icons';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Duration, Ease } from '@/constants/animations';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { adaptiveFrameStyle, PRIMARY_SAFE_AREA_EDGES } from '@/lib/adaptive-layout';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { useTheme } from '@/lib/theme';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { useUnfoldStore } from '@/lib/store';
import { resolveStackRoute, type TabGroup } from '@/lib/tab-stack-routes';
import { normalizeSoapResponses } from '@/lib/journal-entry-state';
import { format } from 'date-fns';
import { Typography } from '@/constants/typography';
import { ReaderText } from '@/components/reading/ReaderText';

// Invalidate only the native text measurements on a live type-size change.
// Journal entries keep unlimited scaling, not the devotional reader's 1.8× cap.
function JournalText(props: TextProps) {
  return <ReaderText {...props} maxFontSizeMultiplier={0} />;
}

function SoapSectionDisplay({
  label,
  value,
  colors,
}: {
  label: string;
  value: string;
  colors: { text: string; textMuted: string };
}) {
  if (!value.trim()) return null;
  return (
    <View
      accessible
      accessibilityLabel={`${label}. ${value}`}
      style={{ marginBottom: Spacing['6'] }}
    >
      <JournalText
        style={{
          ...Typography.cardMeta,
          color: colors.textMuted,
          marginBottom: Spacing['2'],
        }}
      >
        {label}
      </JournalText>
      <JournalText
        style={{
          fontFamily: FontFamily.body,
          fontSize: FontSize.base,
          color: colors.text,
          lineHeight: Leading[26],
        }}
      >
        {value}
      </JournalText>
    </View>
  );
}

export default function JournalDetailScreen({ hostTab }: { hostTab?: TabGroup } = {}) {
  const router = useRouter();
  const guardedBack = useGuardedBack();
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const adaptiveLayout = useAdaptiveLayout();
  const clusterFrameStyle = adaptiveFrameStyle(adaptiveLayout.clusterMaxWidth);
  const readableFrameStyle = adaptiveFrameStyle(adaptiveLayout.readableMaxWidth);
  const params = useLocalSearchParams<{ entryId: string }>();

  const entryId = params.entryId ?? '';

  const journalEntries = useUnfoldStore((s) => s.journalEntries);
  const devotionals = useUnfoldStore((s) => s.devotionals);

  const entry = journalEntries.find((e) => e.id === entryId);
  const devotional = devotionals.find((d) => d.id === entry?.devotionalId);

  // Shared by both header carets (the not-found shell and the entry itself).
  // journal-detail is deep-link allowlisted, so an arrival from an `unfold://`
  // link has no stack to pop.
  const handleBack = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    guardedBack();
  }, [guardedBack]);

  if (!entry) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <SafeAreaView style={{ flex: 1 }} edges={PRIMARY_SAFE_AREA_EDGES}>
          <View style={[clusterFrameStyle, { flex: 1 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing['4'], paddingVertical: Spacing['3'] }}>
            <TouchableOpacity
              onPress={handleBack}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              activeOpacity={PressOpacity.default}
              style={{ padding: Spacing['2'] }}
              accessibilityRole="button"
              accessibilityLabel="Go back"
            >
              <CaretLeftIcon size={IconSize['2xl']} color={colors.textMuted} weight="light" />
            </TouchableOpacity>
          </View>
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: Spacing['6'] }}>
            <JournalText style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.base, color: colors.textMuted, marginBottom: Spacing['1'] }}>
              Entry not found
            </JournalText>
            <JournalText style={{ fontFamily: FontFamily.body, fontSize: FontSize.sm, color: colors.textMuted, textAlign: 'center' }}>
              This entry may have been removed.
            </JournalText>
          </View>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  const entryDate = format(new Date(entry.createdAt), 'MMMM d, yyyy');
  const dayTitle = devotional?.days.find((d) => d.dayNumber === entry.dayNumber)?.title ?? '';
  const soapResponses = normalizeSoapResponses(entry.soapResponses);
  // The editor opens by series and day, so offer it only when that leads back
  // to this same entry.
  const canEdit = devotional != null
    && journalEntries.find((e) => e.devotionalId === entry.devotionalId && e.dayNumber === entry.dayNumber)?.id === entry.id;
  const handleEdit = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({
      pathname: resolveStackRoute(hostTab, 'journal'),
      params: { devotionalId: entry.devotionalId, dayNumber: String(entry.dayNumber) },
    });
  };
  const hasSoapContent = soapResponses && (
    soapResponses.scripture.trim() ||
    soapResponses.observation.trim() ||
    soapResponses.application.trim() ||
    soapResponses.prayer.trim()
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <SafeAreaView style={{ flex: 1 }} edges={PRIMARY_SAFE_AREA_EDGES}>
        <View style={clusterFrameStyle}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing['4'], paddingVertical: Spacing['3'] }}>
          <TouchableOpacity
            onPress={handleBack}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            activeOpacity={PressOpacity.default}
            style={{ padding: Spacing['2'] }}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <CaretLeftIcon size={IconSize['2xl']} color={colors.textMuted} weight="light" />
          </TouchableOpacity>
          {canEdit ? (
            <PressScale
              onPress={handleEdit}
              activeOpacity={PressOpacity.default}
              style={{ minHeight: 44, minWidth: 44, paddingHorizontal: Spacing['2'], alignItems: 'center', justifyContent: 'center' }}
              accessibilityRole="button"
              accessibilityLabel="Edit this reflection"
              testID="journal-detail-edit"
            >
              <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.base, color: colors.accent }}>Edit</Text>
            </PressScale>
          ) : null}
        </View>
        </View>

        <ScrollView
          contentContainerStyle={{ paddingHorizontal: Spacing['6'], paddingTop: Spacing['6'], paddingBottom: Spacing[10] }}
          showsVerticalScrollIndicator={false}
        >
          <View style={readableFrameStyle}>
          <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}>
            <View style={{ marginBottom: Spacing['6'] }}>
              <JournalText
                style={{
                  fontFamily: FontFamily.display,
                  fontSize: FontSize.title,
                  color: colors.text,
                  marginBottom: Spacing['1'],
                }}
              >
                {devotional?.title ?? 'Journal entry'}
              </JournalText>

              {dayTitle ? (
                <JournalText
                  style={{
                    fontFamily: FontFamily.ui,
                    fontSize: FontSize.sm,
                    color: colors.textMuted,
                    marginBottom: Spacing['2'],
                  }}
                >
                  {dayTitle}
                </JournalText>
              ) : null}

              <JournalText
                style={{
                  ...Typography.cardMeta,
                  color: colors.textMuted,
                }}
              >
                {`Day ${entry.dayNumber} · ${entryDate}`}
              </JournalText>
            </View>

            <View
              style={{
                width: 40,
                height: 1,
                backgroundColor: colors.border,
                marginBottom: Spacing['6'],
              }}
            />

            {entry.content.trim().length > 0 && (
              <JournalText
                style={{
                  fontFamily: FontFamily.body,
                  fontSize: FontSize.body,
                  color: colors.text,
                  lineHeight: Leading[28],
                }}
              >
                {entry.content}
              </JournalText>
            )}

            {hasSoapContent && soapResponses && (
              <View style={{ marginTop: entry.content.trim().length > 0 ? Spacing['8'] : 0 }}>
                <SoapSectionDisplay label="Scripture" value={soapResponses.scripture} colors={colors} />
                <SoapSectionDisplay label="Observation" value={soapResponses.observation} colors={colors} />
                <SoapSectionDisplay label="Application" value={soapResponses.application} colors={colors} />
                <SoapSectionDisplay label="Prayer" value={soapResponses.prayer} colors={colors} />
              </View>
            )}

            {entry.questionResponses && entry.questionResponses.length > 0 && (
              <View style={{ marginTop: entry.content.trim().length > 0 || hasSoapContent ? Spacing['8'] : 0 }}>
                {entry.questionResponses
                  .filter((qr) => qr.response.trim().length > 0)
                  .map((qr) => (
                    <View
                      key={qr.question}
                      style={{
                        marginBottom: Spacing['6'],
                      }}
                    >
                      <JournalText
                        style={{
                          fontFamily: FontFamily.bodyItalic,
                          fontSize: FontSize.sm,
                          color: colors.textMuted,
                          lineHeight: Leading[22],
                          marginBottom: Spacing['2'],
                        }}
                      >
                        {qr.question}
                      </JournalText>
                      <JournalText
                        style={{
                          fontFamily: FontFamily.body,
                          fontSize: FontSize.base,
                          color: colors.text,
                          lineHeight: Leading[26],
                        }}
                      >
                        {qr.response}
                      </JournalText>
                    </View>
                  ))}
              </View>
            )}

            {entry.prayerRequests && entry.prayerRequests.length > 0 && (
              <View style={{ marginTop: Spacing['8'] }}>
                {entry.prayerRequests.map((prayer) => (
                  <View
                    key={prayer.id}
                    accessible
                    accessibilityRole="text"
                    accessibilityLabel={
                      prayer.isAnswered && prayer.answeredAt
                        ? `${prayer.text}. Answered ${format(new Date(prayer.answeredAt), 'MMM d, yyyy')}`
                        : prayer.text
                    }
                    accessibilityState={{ checked: prayer.isAnswered }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'flex-start',
                      gap: Spacing['2.5'],
                      marginBottom: Spacing['3.5'],
                      paddingLeft: Spacing['1'],
                    }}
                  >
                    {prayer.isAnswered ? (
                      <CheckCircleIcon size={IconSize.md} color={colors.accent} weight="fill" style={{ marginTop: Spacing[1] }} />
                    ) : (
                      <View
                        style={{
                          width: 16,
                          height: 16,
                          borderRadius: Radius.sm,
                          borderWidth: 1.5,
                          borderColor: colors.textHint,
                          marginTop: Spacing[1],
                        }}
                      />
                    )}
                    <View style={{ flex: 1 }}>
                      <JournalText
                        style={{
                          fontFamily: FontFamily.body,
                          fontSize: FontSize.subhead,
                          color: prayer.isAnswered ? colors.textMuted : colors.text,
                          lineHeight: Leading[24],
                          textDecorationLine: prayer.isAnswered ? 'line-through' : 'none',
                        }}
                      >
                        {prayer.text}
                      </JournalText>
                      {prayer.isAnswered && prayer.answeredAt && (
                        <JournalText
                          style={{
                            ...Typography.cardMeta,
                            color: colors.textMuted,
                            marginTop: Spacing['1'],
                          }}
                        >
                          {`Answered ${format(new Date(prayer.answeredAt), 'MMM d, yyyy')}`}
                        </JournalText>
                      )}
                    </View>
                  </View>
                ))}
              </View>
            )}
          </Animated.View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
