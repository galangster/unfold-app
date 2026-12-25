import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { BookmarkSimpleIcon, CaretLeftIcon, WavesIcon } from '@/components/icons';
import { ActionRow, useChoiceAfterClose } from '@/components/ui/ActionRow';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { PressScale } from '@/components/ui/PressScale';
import { SegmentButton } from '@/components/ui/SegmentButton';
import { Sheet } from '@/components/ui/Sheet';
import { Gap, IconSize, IconWeight, Size, Spacing } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { Touch } from '@/lib/haptics';
import { mixName } from '@/lib/meditation/mix';
import { lengthsOf, minutesOf, PRACTICES, type Guidance, type Length, type Meditation, type Voice } from '@/lib/meditation/model';
import { mixMeditation } from '@/lib/meditation/player';
import { useMeditationChoices } from '@/lib/meditation/state';
import { useTheme } from '@/lib/theme';
import { SoundMixer } from './SoundMixer';

const LENGTH_NAMES: Record<Length, string> = { short: 'Short', standard: 'Standard', long: 'Long' };
const GUIDANCE_NAMES: Record<Guidance, string> = { full: 'Full', some: 'Some', quiet: 'Mostly quiet' };
const VOICE_NAMES: Record<Voice, string> = { phoebe: 'Phoebe', silas: 'Silas' };

function Choice<T extends string>({ title, note, options, value, onChange }: {
  title: string;
  note?: string;
  options: readonly { id: T; label: string; said?: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.choice}>
      <Text accessibilityRole="header" style={[styles.label, { color: colors.text }]}>{title}</Text>
      <View style={styles.options}>
        {options.map(({ id, label, said }) => (
          <SegmentButton
            key={id}
            label={label}
            selected={value === id}
            accessibilityLabel={`${title}: ${said ?? label}`}
            onPress={() => { void Touch.select(); onChange(id); }}
            style={styles.option}
          />
        ))}
      </View>
      {note ? <Text style={[styles.note, { color: colors.textMuted }]}>{note}</Text> : null}
    </View>
  );
}

/** What a meditation is, and how the reader wants it: its length, how much is said, the voice and the sound. */
export function MeditationSheet({ meditation, onClose, onBegin }: {
  /** Null while it is closed. */
  meditation: Meditation | null;
  onClose: () => void;
  /** Asked for once the sheet is gone. */
  onBegin: (meditation: Meditation) => void;
}) {
  const { colors } = useTheme();
  // The last one stays drawn while the sheet leaves.
  const [shown, setShown] = useState(meditation);
  const [mixing, setMixing] = useState(false);
  useEffect(() => {
    if (!meditation) return;
    setShown(meditation);
    setMixing(false);
  }, [meditation]);
  const { length, guidance, voice, mix, saved, set, toggleSaved } = useMeditationChoices();
  const { handleClosed, choose } = useChoiceAfterClose(onClose);
  if (!shown) return null;

  const { practice } = shown;
  const lengths = lengthsOf(practice);
  const isSaved = saved.includes(shown.id);

  return (
    <Sheet visible={meditation !== null} onClose={handleClosed} bottomPadding={Spacing['6']}>
      {(dismiss) => mixing ? (
        <View testID="meditation-sheet-sound">
          <View style={styles.back}>
            <PressScale onPress={() => setMixing(false)} accessibilityRole="button" accessibilityLabel="Back to the meditation" style={styles.icon}>
              <CaretLeftIcon size={IconSize.xl} color={colors.text} weight={IconWeight.base} />
            </PressScale>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>Sound</Text>
          </View>
          <SoundMixer mix={mix} onChange={mixMeditation} />
        </View>
      ) : (
        <View testID="meditation-sheet">
          <View style={styles.head}>
            <View style={styles.words}>
              <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{shown.title}</Text>
              <Text style={[styles.meta, { color: colors.textMuted }]}>{`${shown.reference} · ${PRACTICES[practice].name}`}</Text>
            </View>
            <PressScale
              onPress={() => { void Touch.tap(); toggleSaved(shown.id); }}
              accessibilityRole="button"
              accessibilityLabel={isSaved ? 'Remove from saved' : 'Save'}
              accessibilityState={{ selected: isSaved }}
              style={styles.icon}
              testID="meditation-save"
            >
              <BookmarkSimpleIcon size={IconSize['2xl']} color={isSaved ? colors.accent : colors.text} weight={isSaved ? IconWeight.on : IconWeight.base} />
            </PressScale>
          </View>
          <Text style={[styles.line, { color: colors.text }]}>{shown.line}</Text>
          {lengths.length > 1 ? (
            <Choice
              title="Length"
              options={lengths.map((id) => ({ id, label: `${minutesOf(practice, id)} min`, said: `${LENGTH_NAMES[id]}, ${minutesOf(practice, id)} minutes` }))}
              value={length}
              onChange={(next) => set({ length: next })}
            />
          ) : null}
          <Choice
            title="Guidance"
            options={(Object.keys(GUIDANCE_NAMES) as Guidance[]).map((id) => ({ id, label: GUIDANCE_NAMES[id] }))}
            value={guidance}
            onChange={(next) => set({ guidance: next })}
          />
          <Choice
            title="Voice"
            note="Both voices are AI."
            options={(Object.keys(VOICE_NAMES) as Voice[]).map((id) => ({ id, label: VOICE_NAMES[id] }))}
            value={voice}
            onChange={(next) => set({ voice: next })}
          />
          {/* One for right now has a calm sound of its own. */}
          {practice === 'now' ? null : (
            <View style={styles.sound}>
              <ActionRow Icon={WavesIcon} title="Sound" detail={mixName(mix)} onPress={() => setMixing(true)} testID="meditation-sound" />
            </View>
          )}
          <Button
            size="hero"
            fullWidth
            lit
            label="Begin"
            onPress={choose(dismiss, () => onBegin(shown))}
            testID="meditation-begin"
          />
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing['3'] },
  back: { flexDirection: 'row', alignItems: 'center', gap: Spacing['1'], marginBottom: Gap.inside, marginLeft: -Spacing['3'] },
  words: { flex: 1, gap: Spacing['1'] },
  icon: { width: Size.touch, height: Size.touch, alignItems: 'center', justifyContent: 'center' },
  title: { ...Typography.sheetTitle },
  meta: { ...Typography.cardMeta },
  line: { ...Typography.bodyMd, marginTop: Gap.inside },
  choice: { marginTop: Spacing['6'], gap: Gap.inside },
  label: { ...Type.line.medium.base },
  options: { flexDirection: 'row', gap: Spacing['2'] },
  option: { flex: 1 },
  note: { ...Type.block.text.sm },
  sound: { marginTop: Spacing['4'], marginBottom: Spacing['6'] },
});
