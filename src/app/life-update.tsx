import { useRef, useState } from 'react';
import { Alert, Keyboard, StyleSheet, useWindowDimensions, View } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { AppText as Text } from '@/components/ui/AppText';
import { Redirect, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LifeContextInput } from '@/components/LifeContextInput';
import { CrisisHelp } from '@/components/journal/CrisisHelp';
import { XIcon } from '@/components/icons';
import { CompanionAvatar } from '@/components/companion/CompanionAvatar';
import { Kindled } from '@/components/light/Kindled';
import { PageLight } from '@/components/light/PageLight';
import { Unveil } from '@/components/light/Unveil';
import { Button } from '@/components/ui';
import { PressScale } from '@/components/ui/PressScale';
import { ExclusiveOfferSheet } from '@/components/ExclusiveOfferSheet';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { useCreationGate } from '@/hooks/useCreationGate';
import { Type, Typography } from '@/constants/typography';
import { useHasHydrated, useUnfoldStore } from '@/lib/store';
import { crisisMentions, namesCrisis } from '@/lib/crisis-words';
import { useTheme } from '@/lib/theme';
import { canSaveLifeContext, hasLifeContextAnswer, LIFE_CONTEXT_PROMISE, LIFE_CONTEXT_QUESTION, lifeContextExcerpt } from '@/lib/life-context';
import { captureSyncSession, isSyncSessionCurrent } from '@/lib/sync-session-fence';
import { Veil } from '@/constants/tint';
import { IconSize, PressOpacity, Spacing, IconWeight, Size, Page, Gap, Measure } from '@/constants/spacing';

/** Below this the text field would start under the main button. */
const SHORT_SCREEN_HEIGHT = 740;
/** Above this the question needs the whole width, so the companion stands over it. */
const STACKED_FROM = 1.6;
const DOUBLE_TAP_MS = 500;

export default function LifeUpdateScreen() {
  const hydrated = useHasHydrated();
  const user = useUnfoldStore((state) => state.user);
  if (!hydrated) return null;
  if (!user?.hasCompletedOnboarding) return <Redirect href="/onboarding" />;
  return <LifeUpdateForm />;
}

function LifeUpdateForm() {
  const router = useRouter();
  const close = useGuardedBack();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const newSeries = next === 'series';
  const { colors, isDark } = useTheme();
  const { gate, showExclusiveOffer, dismissOffer, handleOfferVerifiedExit } = useCreationGate();
  // Each intake keeps its own unsent text. "Share an update" edits the saved
  // context; a new series asks afresh and opens blank unless it has unsent text.
  const readDraft = () => {
    const state = useUnfoldStore.getState();
    return newSeries ? state.newSeriesLifeDraft : state.lifeContextDraft;
  };
  const writeDraft = (value: string | null) => {
    const state = useUnfoldStore.getState();
    // An emptied new-series field is no unsent writing.
    if (newSeries) state.setNewSeriesLifeDraft(value || null);
    else state.setLifeContextDraft(value);
  };
  const [text, setText] = useState(() => readDraft() ?? (newSeries ? '' : useUnfoldStore.getState().user?.currentSituation ?? ''));
  const [saved, setSaved] = useState(false);
  const [editing, setEditing] = useState(false);
  const [recording, setRecording] = useState(false);
  const isFocused = useIsFocused();
  const [footerHeight, setFooterHeight] = useState(0);
  const insets = useSafeAreaInsets();
  const { height, fontScale } = useWindowDimensions();
  const short = height < SHORT_SCREEN_HEIGHT;
  const session = useRef(captureSyncSession());
  const leaving = useRef(false);
  const savedAt = useRef(0);

  const finish = (save: boolean) => {
    if (leaving.current || !isSyncSessionCurrent(session.current)) return;
    if (save && !canSaveLifeContext(text)) return;
    const state = useUnfoldStore.getState();
    if (!state.user) return;
    if (save && (!newSeries || hasLifeContextAnswer(text))) {
      state.updateUser({ currentSituation: text });
    }
    // Saving ends the unsent text; so does skipping a new series' question.
    if (save || newSeries) writeDraft(null);
    if (newSeries) {
      // The last intake's deeper answers and read feed only a new series' first
      // plan. Retire them before the gate: its paywall routes can start it too.
      state.updateUser({ diagnosticAnswers: undefined, mirrorWorkingRead: undefined, mirrorCorrection: undefined });
      if (!gate()) return;
      leaving.current = true;
      router.replace('/generating');
    } else {
      Keyboard.dismiss();
      savedAt.current = Date.now();
      setSaved(true);
    }
  };

  // Done stands where Save was, so the second tap of a double tap is not a Done.
  const done = () => {
    if (Date.now() - savedAt.current > DOUBLE_TAP_MS) close();
  };

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      {/* The light comes down to the words once they are kept. */}
      <PageLight at={saved ? KEPT_LIGHT : ASKING_LIGHT} strength={saved ? 1 : Veil.half} rises />
      <View style={styles.screen}>
        {/* The small line shares the close button's row, which brings the writing box higher. */}
        <View style={styles.header}>
          {newSeries ? <Text style={[styles.eyebrow, { color: colors.textMuted }]}>Before your next series</Text> : <View />}
          <PressScale activeOpacity={PressOpacity.default} onPress={close} style={styles.close} accessibilityRole="button" accessibilityLabel="Close life update">
            <XIcon size={IconSize['2xl']} color={colors.textMuted} weight={IconWeight.base} />
          </PressScale>
        </View>
        <KeyboardAwareScrollView style={styles.screen} bottomOffset={footerHeight + Spacing[3]} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          {saved ? (
            <LifeUpdateKept text={text} />
          ) : (
            <>
              <View style={[styles.question, fontScale > STACKED_FROM && styles.stacked]}>
                <View accessible={false} importantForAccessibility="no-hide-descendants">
                  <CompanionAvatar size={short ? 56 : 72} expression="welcome" idleStyle="inviting" active={isFocused && !editing && !recording} />
                </View>
                <View style={fontScale > STACKED_FROM ? styles.stackedWords : styles.words}>
                  <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{LIFE_CONTEXT_QUESTION}</Text>
                  <Text style={[styles.body, { color: colors.textMuted }]}>{LIFE_CONTEXT_PROMISE}</Text>
                </View>
              </View>
              <View style={styles.writing}>
                <LifeContextInput page compact={short} value={text} colors={colors} isDark={isDark} onEditingChange={setEditing} onRecordingChange={setRecording} onChangeText={(value) => {
                  if (!isSyncSessionCurrent(session.current)) return;
                  setText(value);
                  writeDraft(value);
                }} />
                {readDraft() !== null && (
                  <Button variant="ghost" quiet label="Discard unfinished edits" onPress={() => {
                    Alert.alert('Discard changes?', 'Your saved life context will stay unchanged.', [
                      { text: 'Keep editing', style: 'cancel' },
                      { text: 'Discard', style: 'destructive', onPress: () => {
                        writeDraft(null);
                        close();
                      } },
                    ]);
                  }} />
                )}
              </View>
            </>
          )}
        </KeyboardAwareScrollView>
        {/* The main button stays in view, above the keyboard too. */}
        <KeyboardStickyView offset={{ closed: 0, opened: insets.bottom }}>
          <View onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)} style={[styles.footer, { backgroundColor: colors.background }]}>
            {saved ? (
              <Button size="hero" label="Done" onPress={done} />
            ) : (
              <>
                <Button size="hero" label={newSeries ? 'Save and continue' : 'Save'} disabled={!canSaveLifeContext(text)} onPress={() => finish(true)} />
                {/* Without a series to start, skipping is the same as Close. */}
                {newSeries && <Button variant="ghost" quiet label="Skip" accessibilityHint="Keeps your saved context and creates the series" onPress={() => finish(false)} />}
              </>
            )}
          </View>
        </KeyboardStickyView>
      </View>
      <ExclusiveOfferSheet visible={showExclusiveOffer} onDismiss={dismissOffer} onPurchaseSuccess={handleOfferVerifiedExit} surface="churned_sheet" context="churned" />
    </SafeAreaView>
  );
}

/** Their own words, held in the light, and what happens to them next. */
function LifeUpdateKept({ text }: { text: string }) {
  const { colors } = useTheme();
  // Words that name a crisis get help in place of the celebration.
  const inCrisis = namesCrisis(crisisMentions(text));
  const excerpt = inCrisis ? '' : lifeContextExcerpt(text);
  return (
    <View style={styles.kept}>
      {!inCrisis && <Kindled visible size={56} />}
      <View style={styles.keptWords}>
        <Unveil text="Saved" containerStyle={styles.centered} style={[styles.title, { color: colors.text }]} />
        <Text style={[styles.body, styles.centerText, { color: colors.textMuted }]}>It shapes days not yet written.</Text>
      </View>
      <CrisisHelp words={text} />
      {excerpt ? <Text style={[styles.excerpt, { color: colors.text }]}>“{excerpt}”</Text> : null}
    </View>
  );
}

const ASKING_LIGHT = { x: 0.16, y: 0.12 };
const KEPT_LIGHT = { x: 0.5, y: 0.36 };

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', maxWidth: Measure.page, alignSelf: 'center', paddingLeft: Spacing[6], paddingRight: Spacing[3] },
  close: { width: Size.touch, height: Size.touch, alignItems: 'center', justifyContent: 'center' },
  footer: { width: '100%', maxWidth: Measure.page, alignSelf: 'center', paddingHorizontal: Page.gutter, paddingVertical: Spacing[3], gap: Spacing[1] },
  content: { flexGrow: 1, width: '100%', maxWidth: Measure.page, alignSelf: 'center', paddingHorizontal: Page.gutter, paddingTop: Spacing[3], paddingBottom: Spacing[3], gap: Gap.between },
  eyebrow: { flexShrink: 1, ...Type.block.text.footnote },
  title: { ...Typography.onboardingHeadline },
  body: { ...Type.read.text.sm },
  writing: { flexGrow: 1, gap: Spacing[1] },
  question: { flexDirection: 'row', alignItems: 'center', gap: Spacing[4] },
  words: { flex: 1, gap: Spacing[1] },
  stacked: { flexDirection: 'column', alignItems: 'flex-start' },
  stackedWords: { gap: Spacing[1] },
  kept: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Gap.between, paddingBottom: Spacing[16] },
  keptWords: { alignItems: 'center', gap: Spacing[2] },
  centered: { alignItems: 'center' },
  centerText: { textAlign: 'center' },
  excerpt: { ...Type.block.title.xl, textAlign: 'center' },
});
