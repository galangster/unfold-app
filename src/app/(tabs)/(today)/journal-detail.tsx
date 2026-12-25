import { JournalGate } from '@/components/journal/JournalGate';
import { Arrive } from '@/lib/arrive';
import { useCallback, useRef } from 'react';
import { ScrollView, StyleSheet, View, type TextProps } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { CaretRightIcon, CheckCircleIcon } from '@/components/icons';
import { Radius } from '@/constants/radius';
import { Spacing, IconSize, PressOpacity, IconWeight, Size, Stroke, Page } from '@/constants/spacing';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { adaptiveFrameStyle, PRIMARY_SAFE_AREA_EDGES } from '@/lib/adaptive-layout';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { useTheme } from '@/lib/theme';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { useUnfoldStore } from '@/lib/store';
import { followSetupReading } from '@/lib/followed-reading';
import { resolveStackRoute, type TabGroup } from '@/lib/tab-stack-routes';
import { normalizeSoapResponses } from '@/lib/journal-entry-state';
import { format } from 'date-fns';
import { Type, Typography } from '@/constants/typography';
import { ReaderText } from '@/components/reading/ReaderText';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { MissingContent } from '@/components/MissingContent';
import { Touch } from '@/lib/haptics';
import { PageLight } from '@/components/light/PageLight';
import { PressFade } from '@/components/ui/PressFade';
import { Tracking } from '@/constants/fonts';
import { splitLead } from '@/lib/journal-lead';
import { sortJournalItemsByDateDescending } from '@/lib/journal-month-groups';
import { entryWords } from '@/lib/journal-words';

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
    <View accessible accessibilityLabel={`${label}. ${value}`} style={styles.passage}>
      <JournalText style={[styles.asked, Typography.cardMeta, { color: colors.textMuted }]}>{label}</JournalText>
      <JournalText style={[styles.words, { color: colors.text }]}>{value}</JournalText>
    </View>
  );
}

/** A written page. Opened from a reading, it stands behind the journal's lock too. */
export default function JournalDetailScreen(props: { hostTab?: TabGroup } = {}) {
  return (
    <JournalGate withBack>
      <WrittenPage {...props} />
    </JournalGate>
  );
}

function WrittenPage({ hostTab }: { hostTab?: TabGroup }) {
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

  // The page of the setup reading gets a new id when that reading becomes day
  // one, so an open one is found again by its series and day.
  const shownRef = useRef<{ id: string; devotionalId: string; dayNumber: number } | null>(null);
  const held = journalEntries.find((e) => e.id === entryId);
  if (held) shownRef.current = held;
  const shown = shownRef.current?.id === entryId ? shownRef.current : null;
  const movedTo = followSetupReading(shown?.devotionalId, devotionals);
  const entry = held ?? (shown && movedTo !== shown.devotionalId
    ? journalEntries.find((e) => e.devotionalId === movedTo && e.dayNumber === shown.dayNumber)
    : undefined);
  const devotional = devotionals.find((d) => d.id === entry?.devotionalId);

  // Shared by both header carets (the not-found shell and the entry itself).
  // journal-detail is deep-link allowlisted, so an arrival from an `unfold://`
  // link has no stack to pop.
  const handleBack = useCallback(() => {
    Touch.tap();
    guardedBack();
  }, [guardedBack]);

  if (!entry) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <SafeAreaView style={{ flex: 1 }} edges={PRIMARY_SAFE_AREA_EDGES}>
          <View style={[clusterFrameStyle, { flex: 1 }]}>
          <ScreenHeader onBack={handleBack} />
          <MissingContent
            testID="journal-entry-missing"
            title="This entry isn’t here"
            message="It was deleted, or is on another device."
            actionLabel="Journal"
            onAction={() => router.replace('/(tabs)/(journal)')}
          />
          </View>
        </SafeAreaView>
      </View>
    );
  }

  const entryDate = format(new Date(entry.createdAt), 'EEEE, MMMM d, yyyy');
  const dayTitle = devotional?.days.find((d) => d.dayNumber === entry.dayNumber)?.title ?? '';
  const scripture = devotional?.days.find((d) => d.dayNumber === entry.dayNumber)?.scriptureReference ?? '';
  const soapResponses = normalizeSoapResponses(entry.soapResponses);
  // The editor opens by series and day, so offer it only when that leads back
  // to this same entry.
  const canEdit = devotional != null
    && journalEntries.find((e) => e.devotionalId === entry.devotionalId && e.dayNumber === entry.dayNumber)?.id === entry.id;
  const handleEdit = () => {
    Touch.tap();
    router.push({
      pathname: resolveStackRoute(hostTab, 'journal'),
      params: { devotionalId: entry.devotionalId, dayNumber: String(entry.dayNumber) },
    });
  };
  const answers = (entry.questionResponses ?? []).filter((qr) => qr.response.trim());
  const { lead, rest } = splitLead(entry.content);
  // The journal turns page by page, in the order it was written.
  const written = sortJournalItemsByDateDescending(journalEntries.filter((page) => page.id === entry.id || entryWords(page)), (page) => page.createdAt);
  const place = written.indexOf(entry);
  const newer = written[place - 1];
  const older = written[place + 1];
  const hasSoapContent = soapResponses && (
    soapResponses.scripture.trim() ||
    soapResponses.observation.trim() ||
    soapResponses.application.trim() ||
    soapResponses.prayer.trim()
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <PageLight rises />
      <SafeAreaView style={{ flex: 1 }} edges={PRIMARY_SAFE_AREA_EDGES}>
        <View style={clusterFrameStyle}>
        <ScreenHeader
          onBack={handleBack}
          right={canEdit ? (
            <PressScale
              onPress={handleEdit}
              activeOpacity={PressOpacity.default}
              style={{ minHeight: Size.touch, minWidth: Size.touch, paddingHorizontal: Spacing['2'], alignItems: 'center', justifyContent: 'center' }}
              accessibilityRole="button"
              accessibilityLabel="Edit this reflection"
              testID="journal-detail-edit"
            >
              <Text style={{ ...Type.line.medium.base, color: colors.accent }}>Edit</Text>
            </PressScale>
          ) : null}
        />
        </View>

        <ScrollView
          // Another page starts at its top, and arrives.
          key={entry.id}
          contentContainerStyle={{ paddingHorizontal: Page.gutter, paddingTop: Spacing['6'], paddingBottom: Spacing[10] }}
          showsVerticalScrollIndicator={false}
        >
          <View style={readableFrameStyle}>
          <Animated.View entering={reducedMotion ? undefined : Arrive.soft()}>
            <JournalText accessibilityRole="header" style={[styles.quiet, styles.date, { color: colors.textMuted }]}>{entryDate}</JournalText>
            {lead ? <JournalText style={[styles.lead, { color: colors.text }]}>{lead}</JournalText> : null}
            {rest ? <JournalText style={[styles.words, { color: colors.text }]}>{rest}</JournalText> : null}

            {hasSoapContent && soapResponses && (
              <View style={entry.content.trim() ? styles.part : null}>
                <SoapSectionDisplay label="Scripture" value={soapResponses.scripture} colors={colors} />
                <SoapSectionDisplay label="Observation" value={soapResponses.observation} colors={colors} />
                <SoapSectionDisplay label="Application" value={soapResponses.application} colors={colors} />
                <SoapSectionDisplay label="Prayer" value={soapResponses.prayer} colors={colors} />
              </View>
            )}

            {answers.length > 0 && (
              <View style={entry.content.trim() || hasSoapContent ? styles.part : null}>
                {answers.map((qr) => (
                  <View key={qr.question} style={styles.passage}>
                    <JournalText style={[styles.asked, { color: colors.textMuted }]}>{qr.question}</JournalText>
                    <JournalText style={[styles.words, { color: colors.text }]}>{qr.response}</JournalText>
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
                      <CheckCircleIcon size={IconSize.md} color={colors.accent} weight={IconWeight.on} style={{ marginTop: Spacing[1] }} />
                    ) : (
                      <View
                        style={{
                          width: 16,
                          height: 16,
                          borderRadius: Radius.full,
                          borderWidth: Stroke.strong,
                          borderColor: colors.textHint,
                          marginTop: Spacing[1],
                        }}
                      />
                    )}
                    <View style={{ flex: 1 }}>
                      <JournalText
                        style={{
                          ...Type.read.text.subhead,
                          color: colors.text,
                        }}
                      >
                        {prayer.text}
                      </JournalText>
                      {prayer.isAnswered && prayer.answeredAt && (
                        <JournalText
                          style={{
                            ...Typography.cardMeta,
                            color: colors.accent,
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

            {dayTitle || scripture ? (
              <PressFade
                onPress={() => {
                  Touch.tap();
                  router.push({
                    pathname: resolveStackRoute(hostTab, 'reading'),
                    params: { devotionalId: entry.devotionalId, dayNumber: String(entry.dayNumber) },
                  });
                }}
                accessibilityRole="link"
                accessibilityLabel={`Return to reading: ${dayTitle || scripture}`}
                style={[styles.reading, { borderTopColor: colors.border }]}
              >
                <View style={styles.readingWords}>
                  <JournalText style={[styles.readingTitle, { color: colors.text }]}>{dayTitle || scripture}</JournalText>
                  <JournalText style={[styles.quiet, { color: colors.textMuted }]}>
                    {[`Day ${entry.dayNumber}`, devotional?.title, dayTitle ? scripture : ''].filter(Boolean).join(' · ')}
                  </JournalText>
                </View>
                <CaretRightIcon size={IconSize.md} color={colors.textMuted} weight={IconWeight.base} />
              </PressFade>
            ) : (
              <JournalText style={[styles.quiet, styles.part, { color: colors.textMuted }]}>
                {[`Day ${entry.dayNumber}`, devotional?.title].filter(Boolean).join(' · ')}
              </JournalText>
            )}

            {older || newer ? (
              <View style={styles.pages}>
                {[{ page: older, label: 'Earlier' }, { page: newer, label: 'Later' }].map(({ page, label }) => (page ? (
                  <PressFade
                    key={label}
                    onPress={() => {
                      Touch.tap();
                      router.setParams({ entryId: page.id });
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${label}: ${entryWords(page)}`}
                    style={[styles.page, label === 'Later' && styles.pageLater]}
                  >
                    <Text style={[styles.quiet, { color: colors.accent }]}>{label}</Text>
                    <Text numberOfLines={2} style={[styles.pageWords, label === 'Later' && styles.wordsLater, { color: colors.textMuted }]}>{entryWords(page)}</Text>
                  </PressFade>
                ) : <View key={label} style={styles.page} />))}
              </View>
            ) : null}
          </Animated.View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  quiet: { ...Typography.cardMeta },
  date: { marginBottom: Spacing['4'] },
  lead: { ...Type.block.title.headline, letterSpacing: Tracking.snug, marginBottom: Spacing['4'] },
  words: { ...Type.read.text.body },
  part: { marginTop: Spacing['8'] },
  passage: { marginBottom: Spacing['6'] },
  asked: { ...Type.block.title.lg, marginBottom: Spacing['2'] },
  reading: { marginTop: Spacing['10'], paddingVertical: Spacing['5'], borderTopWidth: Stroke.hair, flexDirection: 'row', alignItems: 'center', gap: Spacing['3'] },
  readingWords: { flex: 1, gap: Spacing['1'] },
  readingTitle: { ...Type.block.title.lg },
  pages: { flexDirection: 'row', gap: Spacing['6'], paddingTop: Spacing['2'] },
  page: { flex: 1, minHeight: Size.touch, gap: Spacing['1'] },
  pageLater: { alignItems: 'flex-end' },
  pageWords: { ...Type.block.text.sm },
  wordsLater: { textAlign: 'right' },
});
