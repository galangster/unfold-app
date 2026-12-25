import { useRef, useState } from 'react';
import { useIsFocused } from 'expo-router';
import { CompanionAvatar } from '@/components/companion/CompanionAvatar';
import { Keyboard, StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { CrisisHelp } from '@/components/journal/CrisisHelp';
import { Input } from '@/components/ui/Input';
import { MicrophoneIcon } from '@/components/icons';
import { Button } from '@/components/ui/Button';
import { WritingField } from '@/components/ui/WritingField';
import { OnboardingVoiceAnswerSheet } from '@/components/onboarding/OnboardingVoiceAnswerSheet';
import { Type } from '@/constants/typography';
import { Corner } from '@/constants/radius';
import type { ColorTheme } from '@/constants/colors';
import { LIFE_CONTEXT_MAX_LENGTH } from '@/lib/life-context';
import { namesCrisis } from '@/lib/crisis-words';
import { useCrisisMentions } from '@/hooks/useCrisisMentions';
import { captureSyncSession, isSyncSessionCurrent } from '@/lib/sync-session-fence';
import { Size, Spacing } from '@/constants/spacing';

export function LifeContextInput({ value, onChangeText, colors, isDark, compact = false, page = false, bare = false, onEditingChange, onRecordingChange }: {
  value: string;
  onChangeText: (text: string) => void;
  colors: ColorTheme;
  isDark: boolean;
  /** A smaller companion, so the text field shows on a short screen. */
  compact?: boolean;
  /** The screen shows the companion itself, and the field takes the room that is left. */
  page?: boolean;
  /** No box and no companion: the page is what is written on, and the words are as large as a title. */
  bare?: boolean;
  onEditingChange?: (editing: boolean) => void;
  onRecordingChange?: (recording: boolean) => void;
}) {
  const [recording, setRecording] = useState(false);
  const [editing, setEditing] = useState(false);
  const isFocused = useIsFocused();
  const { height } = useWindowDimensions();
  const [inputKey, setInputKey] = useState(0);
  const session = useRef(captureSyncSession());
  const needsHelp = namesCrisis(useCrisisMentions(value));
  const overLimit = value.length > LIFE_CONTEXT_MAX_LENGTH;

  const changeEditing = (now: boolean) => {
    setEditing(now);
    onEditingChange?.(now);
  };

  const changeRecording = (now: boolean) => {
    setRecording(now);
    onRecordingChange?.(now);
  };

  const field = {
    defaultValue: value,
    onChangeText,
    onFocus: () => changeEditing(true),
    onBlur: () => changeEditing(false),
    accessibilityLabel: 'Your life update',
    placeholder: page || bare ? 'What’s new, what’s hard, or what you’d like to explore' : 'What’s new?',
    multiline: true,
  };

  return (
    <View style={[styles.container, page && styles.fill]}>
      {!page && !bare && <View style={[styles.companion, compact && styles.companionCompact]} accessible={false} importantForAccessibility="no-hide-descendants">
        <CompanionAvatar size={compact ? 64 : 80} expression="welcome" idleStyle="inviting" active={isFocused && !recording && !editing} />
      </View>}
      <View style={page && styles.fill}>
        {bare ? <WritingField key={inputKey} {...field} scrollEnabled={false} style={styles.inputBare} /> : <Input
          key={inputKey}
          {...field}
          scrollEnabled
          invalid={overLimit}
          wrapperStyle={page && styles.fill}
          containerStyle={[styles.field, page && styles.fill]}
          style={[styles.input, compact && styles.inputCompact, page && [styles.inputPage, { maxHeight: height * (needsHelp ? PAGE_FIELD_SHARE_WITH_HELP : PAGE_FIELD_SHARE) }]]}
        />}
        {/* Speaking fills this same field, so its button stands inside it. */}
        <Button
          variant="soft"
          style={bare ? styles.speakUnder : styles.speak}
          label={value.trim() ? 'Add by voice' : 'Speak'}
          icon={<MicrophoneIcon />}
          accessibilityHint="Record up to 2 minutes, then review the text before using it."
          onPress={() => { Keyboard.dismiss(); changeRecording(true); }}
        />
      </View>
      <CrisisHelp words={value} />
      {value.length > LIFE_CONTEXT_MAX_LENGTH - 500 && (
        <Text accessibilityRole={overLimit ? 'alert' : 'text'} style={[styles.note, { color: overLimit ? colors.error : colors.textMuted }]}>
          {overLimit ? `Keep your update within ${LIFE_CONTEXT_MAX_LENGTH} characters to save it. ` : ''}{value.length} / {LIFE_CONTEXT_MAX_LENGTH}
        </Text>
      )}
      {recording && (
        <OnboardingVoiceAnswerSheet
          visible
          autoStart
          companion
          existingText={value}
          maxLength={LIFE_CONTEXT_MAX_LENGTH}
          prompt="Talk about your life, your questions, or what you're learning. You can review the text before adding it."
          acceptHint="Adds the reviewed text to your life update"
          onClose={() => changeRecording(false)}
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

const SPEAK_INSET = Spacing[3];
/** The most of the screen a page's words take before they scroll inside the field. Less while crisis help stands under it. */
const PAGE_FIELD_SHARE = 0.55;
const PAGE_FIELD_SHARE_WITH_HELP = 0.3;

const styles = StyleSheet.create({
  container: { gap: Spacing[3] },
  fill: { flexGrow: 1 },
  field: { borderRadius: Corner.fieldLarge, paddingBottom: Size.touch + SPEAK_INSET * 2 },
  speak: { position: 'absolute', left: SPEAK_INSET, bottom: SPEAK_INSET },
  companion: { height: 84, alignItems: 'center', justifyContent: 'center' },
  companionCompact: { height: 68 },
  input: { minHeight: 150, maxHeight: 290, ...Type.read.text.body },
  inputCompact: { minHeight: 88 },
  /** Grows with the words; the page scrolls. */
  inputBare: { minHeight: Size.rowLarge, ...Type.read.title['2xl'] },
  speakUnder: { alignSelf: 'flex-start', marginTop: Spacing[3] },
  inputPage: { alignSelf: 'stretch' },
  note: { ...Type.read.text.footnote },
});
