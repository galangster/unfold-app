import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Chip } from '@/components/ui/Chip';
import { Slider } from '@/components/ui/Slider';
import { Gap, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { Touch } from '@/lib/haptics';
import { LAYER_NAMES, LAYERS, PRESETS, presetOf, snapBlend, SOUNDS, type Layer, type Mix } from '@/lib/meditation/mix';
import { useTheme } from '@/lib/theme';

/** What the blend is, for VoiceOver. */
export const blendSaid = (blend: number): string => {
  if (blend === 0.5) return 'Even';
  return `${Math.round(Math.abs(blend - 0.5) * 200)} percent toward the ${blend < 0.5 ? 'sound' : 'voice'}`;
};

/**
 * The sound around a session: a few ready together, one for each layer, how loud
 * it is, and how it stands against the voice. Every change is heard at once.
 */
export function SoundMixer({ mix, onChange }: { mix: Mix; onChange: (mix: Mix) => void }) {
  const { colors } = useTheme();
  const preset = presetOf(mix);
  const label = { ...styles.label, color: colors.text };
  const pick = (layer: Layer, sound: string | null) => onChange({ ...mix, [layer]: { ...mix[layer], sound } });
  return (
    <View testID="sound-mixer">
      <View style={styles.chips}>
        {PRESETS.map(({ id, name, mix: ready }) => (
          <Chip key={id} size="touch" label={name} selected={preset === id} onPress={() => onChange({ ...ready, blend: mix.blend })} testID={`sound-preset-${id}`} />
        ))}
      </View>
      {LAYERS.map((layer) => {
        const { sound, level } = mix[layer];
        return (
          <View key={layer} style={styles.layer}>
            <Text accessibilityRole="header" style={label}>{LAYER_NAMES[layer]}</Text>
            <View style={styles.chips}>
              <Chip size="touch" label="None" selected={sound === null} onPress={() => pick(layer, null)} testID={`sound-${layer}-none`} />
              {SOUNDS[layer].map(({ id, name }) => (
                <Chip key={id} size="touch" label={name} selected={sound === id} onPress={() => pick(layer, id)} testID={`sound-${layer}-${id}`} />
              ))}
            </View>
            {sound === null ? null : (
              <Slider
                accessibilityLabel={`${LAYER_NAMES[layer]} volume`}
                minimumValue={0}
                maximumValue={100}
                step={1}
                value={level}
                onValueChange={(next) => onChange({ ...mix, [layer]: { sound, level: next } })}
                testID={`sound-${layer}-level`}
              />
            )}
          </View>
        );
      })}
      <View style={styles.layer}>
        <Text accessibilityRole="header" style={label}>Balance</Text>
        <Slider
          accessibilityLabel="Balance between the sound and the voice"
          accessibilityValue={{ text: blendSaid(mix.blend) }}
          minimumValue={0}
          maximumValue={1}
          step={0.01}
          value={mix.blend}
          onValueChange={(next) => {
            const blend = snapBlend(next);
            if (blend === mix.blend) return;
            if (blend === 0.5) void Touch.select();
            onChange({ ...mix, blend });
          }}
          testID="sound-balance"
        />
        <View style={styles.ends}>
          <Text style={[styles.end, { color: colors.textMuted }]}>Sound</Text>
          <Text style={[styles.end, { color: colors.textMuted }]}>Voice</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing['2'] },
  layer: { marginTop: Gap.between, gap: Gap.inside },
  label: { ...Type.line.medium.base },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
  end: { ...Type.line.text.sm },
});
