import { useRef, useState } from 'react';
import { useIsFocused } from 'expo-router';
import { CompanionAvatar } from '@/components/companion/CompanionAvatar';
import { Keyboard, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { CrisisHelp } from '@/components/journal/CrisisHelp';
import { Input } from '@/components/ui/Input';
import { VoiceAnswerButton } from '@/components/onboarding/VoiceAnswerButton';
import { OnboardingVoiceAnswerSheet } from '@/components/onboarding/OnboardingVoiceAnswerSheet';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import type { ColorTheme } from '@/constants/colors';
import { LIFE_CONTEXT_MAX_LENGTH } from '@/lib/life-context';
import { captureSyncSession, isSyncSessionCurrent } from '@/lib/sync-session-fence';
import { Spacing } from '@/constants/spacing';

export function LifeContextInput({ value, onChangeText, colors, isDark, compact = false }: {
  value: string;
  onChangeText: (text: string) => void;
  colors: ColorTheme;
  isDark: boolean;
  /** A smaller companion, so the text field shows on a short screen. */
  compact?: boolean;
}) {
  const [recording, setRecording] = useState(false);
  const [editing, setEditing] = useState(false);
  const isFocused = useIsFocused();
  const [inputKey, setInputKey] = useState(0);
  const session = useRef(captureSyncSession());
  const overLimit = value.length > LIFE_CONTEXT_MAX_LENGTH;

  return (
    <View style={styles.container}>
      <View style={[styles.companion, compact && styles.companionCompact]} accessible={false} importantForAccessibility="no-hide-descendants">
        <CompanionAvatar size={compact ? 64 : 120} expression="welcome" idleStyle="inviting" active={isFocused && !recording && !editing} />
      </View>
      <VoiceAnswerButton
        colors={colors}
        label="Record an update"
        onPress={() => { Keyboard.dismiss(); setRecording(true); }}
      />
      <Text style={[styles.label, { color: colors.textMuted }]}>Or write here</Text>
      <Input
        key={inputKey}
        defaultValue={value}
        onChangeText={onChangeText}
        onFocus={() => setEditing(true)}
        onBlur={() => setEditing(false)}
        accessibilityLabel="Your life update"
        placeholder="A life update, a question, something you're learning…"
        multiline
        scrollEnabled
        invalid={overLimit}
        containerStyle={{ borderRadius: Radius.lg }}
        style={styles.input}
      />
      <CrisisHelp words={value} />
      {value.length > LIFE_CONTEXT_MAX_LENGTH - 500 && (
        <Text accessibilityRole={overLimit ? 'alert' : 'text'} style={[styles.note, { color: overLimit ? colors.error : colors.textMuted }]}>
          {overLimit ? `Keep your update within ${LIFE_CONTEXT_MAX_LENGTH} characters to save it. ` : ''}{value.length} / {LIFE_CONTEXT_MAX_LENGTH}
        </Text>
      )}
      <Text style={[styles.note, { color: colors.textMuted }]}>
        Your words help shape your devotionals. You can review and edit them before saving.
      </Text>
      {recording && (
        <OnboardingVoiceAnswerSheet
          visible
          autoStart
          companion
          existingText={value}
          maxLength={LIFE_CONTEXT_MAX_LENGTH}
          prompt="Talk about your life, your questions, or what you're learning. You can review the text before adding it."
          acceptHint="Adds the reviewed text to your life update"
          onClose={() => setRecording(false)}
          onAccept={(text) => {
            if (!isSyncSessionCurrent(session.current)) return;
            onChangeText(text);
            setInputKey((key) => key + 1);
          }}
          previewColors={colors}
          previewIsDark={isDark}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: Spacing[3] },
  companion: { height: 126, alignItems: 'center', justifyContent: 'center' },
  companionCompact: { height: 68 },
  label: { fontFamily: FontFamily.ui, fontSize: FontSize.sm, marginTop: Spacing[2] },
  input: { minHeight: 150, maxHeight: 290, fontSize: FontSize.body, lineHeight: Leading[26] },
  note: { fontFamily: FontFamily.ui, fontSize: FontSize.footnote, lineHeight: Leading[20] },
});
