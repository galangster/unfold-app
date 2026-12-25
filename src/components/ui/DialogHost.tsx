/**
 * Unfold Design System — Dialog
 * A question in the middle of the screen, or a short answer to something that
 * went wrong. Ask with `showDialog` from lib/dialog; this draws it, once, in the
 * root layout.
 *
 * On iPhone it sits over the whole window, because the app's own modal would
 * open behind a sheet that is already up.
 */

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, AppState, findNodeHandle, Modal, Platform, ScrollView, StyleSheet, View, type AlertButton } from 'react-native';
import Animated, { cancelAnimation, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FullWindowOverlay } from 'react-native-screens';
import { Move } from '@/constants/animations';
import { Fixed } from '@/constants/colors';
import { Layer, Measure, Page, Spacing } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { answerDialog, clearDialog, currentDialog, registerDialogHost, subscribeDialogs, wayOut, type Dialog } from '@/lib/dialog';
import { AlwaysDarkTheme, useTheme } from '@/lib/theme';
import { shouldShowPrivacyShield } from '@/components/PrivacyShield';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { FloatingSurface } from './FloatingSurface';

/** Close to full size already, so it settles rather than grows. */
const FROM = 0.98;

function Choice({ choice, leads, beside, onPress }: { choice: AlertButton; leads: boolean; /** Another choice leads, so this one stays quiet. */ beside: boolean; onPress: () => void }) {
  const look = choice.style === 'cancel'
    ? ({ variant: 'ghost', quiet: true } as const)
    : choice.style === 'destructive'
      ? ({ variant: 'destructive', destructiveStyle: beside ? 'outline' : 'filled' } as const)
      : ({ variant: leads ? 'primary' : 'secondary' } as const);
  // The words come from the question, so the place it was asked plays the touch.
  return <Button {...look} size="lg" fullWidth haptic={false} label={choice.text ?? 'OK'} onPress={onPress} />;
}

function Question({ dialog }: { dialog: Dialog }) {
  const { id, title, message, choices, options } = dialog;
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const insets = useSafeAreaInsets();
  const heading = useRef<View>(null);
  const [leaving, setLeaving] = useState(false);
  // The app switcher takes its picture while the app is on its way out.
  const [away, setAway] = useState(() => shouldShowPrivacyShield(AppState.currentState));
  const shown = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    shown.value = reducedMotion ? 1 : withTiming(1, Move.arrive);
    return () => cancelAnimation(shown);
  }, [reducedMotion, shown]);

  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => setAway(shouldShowPrivacyShield(state)));
    return () => listener.remove();
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const frame = requestAnimationFrame(() => {
      const handle = findNodeHandle(heading.current);
      if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const answer = useCallback((run?: () => void) => {
    // Two fingers, or a second tap while it leaves, still give one answer.
    if (!answerDialog(id)) return;
    setLeaving(true);
    if (reducedMotion) clearDialog(id);
    else shown.value = withTiming(0, Move.leave, () => { runOnJS(clearDialog)(id); });
    run?.();
  }, [id, reducedMotion, shown]);

  const out = wayOut(dialog);
  const leave = out ? () => answer(out) : undefined;

  const scrim = useAnimatedStyle(() => ({ opacity: shown.value }));
  const card = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ scale: FROM + (1 - FROM) * shown.value }] }));

  // The way forward first, the way back last.
  const forward = choices.filter((choice) => choice.style !== 'cancel');
  const back = choices.filter((choice) => choice.style === 'cancel');
  const lead = forward.find((choice) => choice.isPreferred) ?? forward.find((choice) => choice.style !== 'destructive');

  const page = (
    <View pointerEvents={leaving ? 'none' : 'auto'} style={[StyleSheet.absoluteFill, styles.over, away && styles.away]}>
      <Animated.View
        style={[StyleSheet.absoluteFill, styles.scrim, scrim]}
        onStartShouldSetResponder={() => true}
        onResponderRelease={options?.cancelable ? leave : undefined}
      />
      <View
        pointerEvents="box-none"
        style={[styles.middle, {
          paddingTop: insets.top + Spacing[4],
          paddingBottom: insets.bottom + Spacing[4],
          paddingLeft: insets.left + Page.gutter,
          paddingRight: insets.right + Page.gutter,
        }]}
      >
        <Animated.View accessibilityViewIsModal onAccessibilityEscape={leave} style={[styles.card, card]}>
          <FloatingSurface shape="dialog" testID="dialog" style={styles.surface}>
            <ScrollView style={styles.words} contentContainerStyle={styles.wordsContent} bounces={false}>
              <View ref={heading} accessible accessibilityRole="header" accessibilityLabel={title}>
                <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
              </View>
              {message ? <Text style={[styles.message, { color: colors.textMuted }]}>{message}</Text> : null}
            </ScrollView>
            <View style={styles.choices}>
              {[...forward, ...back].map((choice, index) => (
                <Choice key={`${index}-${choice.text}`} choice={choice} leads={choice === lead} beside={lead !== undefined} onPress={() => answer(choice.onPress)} />
              ))}
            </View>
          </FloatingSurface>
        </Animated.View>
      </View>
    </View>
  );

  if (Platform.OS === 'ios') return <FullWindowOverlay>{page}</FullWindowOverlay>;
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => leave?.()}>
      {page}
    </Modal>
  );
}

/** Keeps the look it opened with, though the answer may lead to a page with another. */
function Themed({ dialog, dark }: { dialog: Dialog; dark: boolean }) {
  const [opened] = useState(dark);
  const question = <Question dialog={dialog} />;
  return opened ? <AlwaysDarkTheme>{question}</AlwaysDarkTheme> : question;
}

/** `dark` where the page behind is dark in both themes. */
export function DialogHost({ dark = false }: { dark?: boolean }) {
  useEffect(registerDialogHost, []);
  const dialog = useSyncExternalStore(subscribeDialogs, currentDialog);
  return dialog ? <Themed key={dialog.id} dialog={dialog} dark={dark} /> : null;
}

const styles = StyleSheet.create({
  over: { zIndex: Layer.cover },
  away: { opacity: 0 },
  scrim: { backgroundColor: Fixed.scrim },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { width: '100%', maxWidth: Measure.action, flexShrink: 1 },
  surface: { flexShrink: 1, padding: Spacing[5], paddingTop: Spacing[6] },
  words: { flexGrow: 0, flexShrink: 1 },
  wordsContent: { gap: Spacing[2] },
  title: { ...Typography.sheetTitle, textAlign: 'center' },
  message: { ...Type.read.text.subhead, textAlign: 'center' },
  choices: { marginTop: Spacing[6], gap: Spacing[2] },
});
