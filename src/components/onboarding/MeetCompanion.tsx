import { useCallback, useEffect, useRef, useState } from 'react';
import { useIsFocused } from 'expo-router';
import { AccessibilityInfo, Keyboard, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CompanionOrb } from '@/components/CompanionOrb';
import { CompanionShaper } from '@/components/companion/CompanionShaper';
import { LightWords } from '@/components/light/LightWords';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { OptionCard } from '@/components/ui/OptionCard';
import { beat, Narrative } from '@/constants/animations';
import type { ColorTheme } from '@/constants/colors';
import { Corner } from '@/constants/radius';
import { Measure, Page, Spacing } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive } from '@/lib/arrive';
import { COMPANION_PERSONALITIES, type CompanionPersonality } from '@/lib/companion-personality';
import { Touch } from '@/lib/haptics';
import { COMPANION_INTRO_BODY, COMPANION_NAME_LATER_HINT, COMPANION_NAME_MAX_LENGTH, COMPANION_SHAPE_BODY } from '@/lib/support-clarity';

/** A window this short needs the room for the choices. */
const SHORT = 740;
const TITLES: Record<MeetingPage, string> = { look: 'Meet your companion', manner: 'How should it talk with you?' };

/** `look` is its shape, color and name. `manner` is how it should be with the reader. */
export type MeetingPage = 'look' | 'manner';

/** The reader meets the companion in the heart of the field, makes it theirs, and then says how it should be with them. */
export function MeetCompanion({ page, onPageChange, colors, companionName, onCompanionNameChange, companionPersonality, onCompanionPersonalityChange, onContinue }: {
  page: MeetingPage;
  onPageChange: (page: MeetingPage) => void;
  colors: ColorTheme;
  companionName: string;
  onCompanionNameChange: (name: string) => void;
  companionPersonality: CompanionPersonality;
  onCompanionPersonalityChange: (personality: CompanionPersonality) => void;
  onContinue: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { fontScale, height } = useWindowDimensions();
  const isFocused = useIsFocused();
  const { reducedMotion } = useAccessibleAnimation();
  // The keyboard lifts the whole step, so the page area shrinks. While the name
  // field has focus, each shrink scrolls the page to its end, where the field
  // sits, so the field stays above the button.
  const scrollRef = useRef<ScrollView>(null);
  const isNaming = useRef(false);
  const keepNameInView = useCallback(() => {
    if (isNaming.current) scrollRef.current?.scrollToEnd({ animated: false });
  }, []);
  // The avoiding view takes its frame relative to its parent, so it needs the
  // distance from the top of the window, which a view at its top edge measures.
  const frameRef = useRef<View>(null);
  const [keyboardOffset, setKeyboardOffset] = useState(0);
  const isLook = page === 'look';
  // Each page starts at its top, and a second quick tap on Continue doesn't pass the one that just came.
  const turnedAt = useRef(0);
  const shownPage = useRef(page);
  useEffect(() => {
    isNaming.current = false;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    if (page === shownPage.current) return;
    shownPage.current = page;
    // The buttons stay where they were, so a screen reader wouldn't know that the page is another.
    AccessibilityInfo.announceForAccessibility(TITLES[page]);
  }, [page]);
  const arriving = (at: number) => (reducedMotion ? undefined : Arrive.tell(beat(at)));

  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={keyboardOffset} style={styles.page}>
      <View
        ref={frameRef}
        collapsable={false}
        onLayout={() => frameRef.current?.measureInWindow((_x, y) => setKeyboardOffset(y))}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      />
      <ScrollView
        ref={scrollRef}
        style={styles.page}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onLayout={keepNameInView}
      >
        {isLook ? (
          <>
            <View style={styles.words}>
              <LightWords header text={TITLES.look} delay={beat(1)} style={styles.headline} />
              <Animated.View entering={arriving(3)}>
                <Text style={[styles.body, { color: colors.textMuted }]}>{COMPANION_SHAPE_BODY}</Text>
              </Animated.View>
            </View>
            <Animated.View entering={arriving(4)} style={styles.shaper}>
              <CompanionShaper size={height < SHORT ? 104 : 168} expression="welcome" active={isFocused} />
            </Animated.View>
            <Animated.View entering={arriving(6)} style={styles.group}>
              {/* Text that is already on screen keeps its old layout when the text size changes, so it starts over. */}
              <Text key={fontScale} style={[styles.label, { color: colors.textMuted }]}>Companion name (optional)</Text>
              <Input
                value={companionName}
                onChangeText={onCompanionNameChange}
                accessibilityLabel="Companion name"
                accessibilityHint={COMPANION_NAME_LATER_HINT}
                placeholder="e.g. Selah or Guide"
                maxLength={COMPANION_NAME_MAX_LENGTH}
                returnKeyType="done"
                submitBehavior="blurAndSubmit"
                onSubmitEditing={Keyboard.dismiss}
                onFocus={() => { isNaming.current = true; }}
                onBlur={() => { isNaming.current = false; }}
                containerStyle={styles.field}
                style={styles.name}
              />
            </Animated.View>
          </>
        ) : (
          <>
            <CompanionOrb accentColor={colors.accent} size={72} expression={companionPersonality} active={isFocused} />
            <View style={styles.words}>
              <LightWords header text={TITLES.manner} delay={beat(1)} style={styles.headline} />
              <Animated.View entering={arriving(3)}>
                <Text style={[styles.body, { color: colors.textMuted }]}>{COMPANION_INTRO_BODY}</Text>
              </Animated.View>
            </View>
            <Animated.View entering={arriving(4)} accessibilityRole="radiogroup" accessibilityLabel="Companion personality" style={styles.group}>
              {COMPANION_PERSONALITIES.map((option) => (
                <OptionCard
                  key={option.value}
                  label={option.label}
                  description={option.description}
                  selected={companionPersonality === option.value}
                  onPress={() => onCompanionPersonalityChange(option.value)}
                />
              ))}
            </Animated.View>
          </>
        )}
      </ScrollView>
      <View style={[styles.action, { paddingBottom: Math.max(insets.bottom, Spacing['4']) }]}>
        <Button size="lg" fullWidth haptic={false} label="Continue" onPress={() => {
          if (Date.now() - turnedAt.current < Narrative.reveal) return;
          Touch.tap();
          if (!isLook) return onContinue();
          turnedAt.current = Date.now();
          Keyboard.dismiss();
          onPageChange('manner');
        }} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { flexGrow: 1, alignItems: 'center', paddingHorizontal: Page.gutter, paddingTop: Spacing['4'], paddingBottom: Spacing['4'], gap: Spacing['5'] },
  words: { alignItems: 'center', gap: Spacing['3'] },
  headline: { ...Typography.onboardingHeadline, textAlign: 'center' },
  body: { ...Typography.bodyMd, textAlign: 'center', maxWidth: Measure.action },
  shaper: { alignSelf: 'stretch' },
  group: { alignSelf: 'stretch', gap: Spacing['2'] },
  label: { ...Typography.cardMeta },
  field: { borderRadius: Corner.fieldLarge, paddingHorizontal: Spacing['5'] },
  name: { ...Type.line.text.lg },
  action: { alignSelf: 'center', width: '100%', maxWidth: Measure.dialog, paddingHorizontal: Page.gutter, paddingTop: Spacing['3'] },
});
