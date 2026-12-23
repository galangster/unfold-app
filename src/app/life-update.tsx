import { useRef, useState } from 'react';
import { Alert, Keyboard, StyleSheet, useWindowDimensions, View } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { AppText as Text } from '@/components/ui/AppText';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LifeContextInput } from '@/components/LifeContextInput';
import { XIcon } from '@/components/icons';
import { Button } from '@/components/ui';
import { PressScale } from '@/components/ui/PressScale';
import { ExclusiveOfferSheet } from '@/components/ExclusiveOfferSheet';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { useCreationGate } from '@/hooks/useCreationGate';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Typography } from '@/constants/typography';
import { useHasHydrated, useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { canSaveLifeContext, hasLifeContextAnswer, LIFE_CONTEXT_INVITATION, LIFE_CONTEXT_QUESTION } from '@/lib/life-context';
import { captureSyncSession, isSyncSessionCurrent } from '@/lib/sync-session-fence';
import { IconSize, PressOpacity, Spacing, IconWeight, Size, Page } from '@/constants/spacing';

/** Below this the text field would start under the main button. */
const SHORT_SCREEN_HEIGHT = 740;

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
  const [footerHeight, setFooterHeight] = useState(0);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const session = useRef(captureSyncSession());
  const leaving = useRef(false);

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
      setSaved(true);
    }
  };

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.screen}>
        {/* The small line shares the close button's row, which brings the writing box higher. */}
        <View style={styles.header}>
          <Text style={[styles.eyebrow, { color: colors.textMuted }]}>{newSeries ? 'Before your next series' : 'A moment for you'}</Text>
          <PressScale activeOpacity={PressOpacity.default} onPress={close} style={styles.close} accessibilityRole="button" accessibilityLabel="Close life update">
            <XIcon size={IconSize['2xl']} color={colors.textMuted} weight={IconWeight.base} />
          </PressScale>
        </View>
        <KeyboardAwareScrollView style={styles.screen} bottomOffset={footerHeight + Spacing[3]} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{saved ? 'Your update is saved.' : LIFE_CONTEXT_QUESTION}</Text>
          <Text style={[styles.body, { color: colors.textMuted }]}>
            {saved ? 'Unfold will use it to shape your upcoming devotionals.' : LIFE_CONTEXT_INVITATION}
          </Text>
          {!saved && (
            <>
              <LifeContextInput compact={height < SHORT_SCREEN_HEIGHT} value={text} colors={colors} isDark={isDark} onChangeText={(value) => {
                if (!isSyncSessionCurrent(session.current)) return;
                setText(value);
                writeDraft(value);
              }} />
              {readDraft() !== null && (
                <Button variant="ghost" quiet label="Discard unfinished edits" onPress={() => {
                  Alert.alert('Discard these edits?', 'Your saved life context will stay unchanged.', [
                    { text: 'Keep editing', style: 'cancel' },
                    { text: 'Discard', style: 'destructive', onPress: () => {
                      writeDraft(null);
                      close();
                    } },
                  ]);
                }} />
              )}
            </>
          )}
        </KeyboardAwareScrollView>
        {/* The main button stays in view, above the keyboard too. */}
        <KeyboardStickyView offset={{ closed: 0, opened: insets.bottom }}>
          <View onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)} style={[styles.footer, { backgroundColor: colors.background }]}>
            {saved ? (
              <Button size="lg" label="Done" onPress={close} />
            ) : (
              <>
                <Button size="lg" label={newSeries ? 'Save and create series' : 'Save update'} disabled={!canSaveLifeContext(text)} onPress={() => finish(true)} />
                {/* Without a series to start, skipping is the same as Close. */}
                {newSeries && <Button variant="ghost" quiet label="Skip for now" accessibilityHint="Keeps your saved context and creates the series" onPress={() => finish(false)} />}
              </>
            )}
          </View>
        </KeyboardStickyView>
      </View>
      <ExclusiveOfferSheet visible={showExclusiveOffer} onDismiss={dismissOffer} onPurchaseSuccess={handleOfferVerifiedExit} surface="churned_sheet" context="churned" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', maxWidth: 600, alignSelf: 'center', paddingLeft: Spacing[6], paddingRight: Spacing[3] },
  close: { width: Size.touch, height: Size.touch, alignItems: 'center', justifyContent: 'center' },
  footer: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: Page.gutter, paddingVertical: Spacing[3], gap: Spacing[1] },
  content: { flexGrow: 1, width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: Page.gutter, paddingTop: Spacing[3], paddingBottom: Spacing[8], gap: Spacing[3] },
  eyebrow: { flexShrink: 1, fontFamily: FontFamily.ui, fontSize: FontSize.footnote, lineHeight: Leading[18] },
  title: { ...Typography.onboardingHeadline },
  body: { fontFamily: FontFamily.body, fontSize: FontSize.body, lineHeight: Leading[28] },
});
