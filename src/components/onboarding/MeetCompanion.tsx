import { useCallback, useRef, useState } from 'react';
import { useIsFocused } from 'expo-router';
import { Keyboard, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CompanionOrb } from '@/components/CompanionOrb';
import { LightWords } from '@/components/light/LightWords';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { OptionCard } from '@/components/ui/OptionCard';
import { beat } from '@/constants/animations';
import type { ColorTheme } from '@/constants/colors';
import { Corner } from '@/constants/radius';
import { Measure, Page, Spacing } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive } from '@/lib/arrive';
import { COMPANION_PERSONALITIES, type CompanionPersonality } from '@/lib/companion-personality';
import { Touch } from '@/lib/haptics';
import { COMPANION_INTRO_BODY, COMPANION_NAME_LATER_HINT, COMPANION_NAME_MAX_LENGTH } from '@/lib/support-clarity';

/** The reader meets the companion in the heart of the field, says how it should be with them, and may name it. */
export function MeetCompanion({ colors, companionName, onCompanionNameChange, companionPersonality, onCompanionPersonalityChange, onContinue }: {
  colors: ColorTheme;
  companionName: string;
  onCompanionNameChange: (name: string) => void;
  companionPersonality: CompanionPersonality;
  onCompanionPersonalityChange: (personality: CompanionPersonality) => void;
  onContinue: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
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
        <CompanionOrb accentColor={colors.accent} size={72} isActive showBadge={false} expression="welcome" idleStyle="joyful" active={isFocused} />
        <View style={styles.words}>
          <LightWords header text="Meet your companion" delay={beat(2)} style={styles.headline} />
          <Animated.View entering={arriving(4)}>
            <Text style={[styles.body, { color: colors.textMuted }]}>{COMPANION_INTRO_BODY}</Text>
          </Animated.View>
        </View>
        <Animated.View entering={arriving(6)} accessibilityRole="radiogroup" accessibilityLabel="Companion personality" style={styles.group}>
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
        <Animated.View entering={arriving(8)} style={styles.group}>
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
      </ScrollView>
      <View style={[styles.action, { paddingBottom: Math.max(insets.bottom, Spacing['4']) }]}>
        <Button size="lg" fullWidth haptic={false} label="Continue" onPress={() => { Touch.tap(); onContinue(); }} />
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
  group: { alignSelf: 'stretch', gap: Spacing['2'] },
  label: { ...Typography.cardMeta },
  field: { borderRadius: Corner.fieldLarge, paddingHorizontal: Spacing['5'] },
  name: { ...Type.line.text.lg },
  action: { alignSelf: 'center', width: '100%', maxWidth: Measure.dialog, paddingHorizontal: Page.gutter, paddingTop: Spacing['3'] },
});
