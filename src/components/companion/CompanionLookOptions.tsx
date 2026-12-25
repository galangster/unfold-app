/**
 * CompanionLookOptions — what the companion is made of, and its halo. The
 * choices are the companion itself, so what is tapped is what appears.
 */
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { alpha, PressScale } from '@/components/ui';
import { CompanionAvatar } from '@/components/companion/CompanionAvatar';
import { Radius } from '@/constants/radius';
import { Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { Type } from '@/constants/typography';
import { COMPANION_HALOS, COMPANION_TONE_NAMES, useCompanionLook, type CompanionHalo, type CompanionTone } from '@/lib/companion-look';
import { signalCompanion } from '@/lib/companion-signal';
import { Touch } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';

const HERO = 104;
const FACE = 40;
const CELL = 48;

const HALO_NAMES: Record<CompanionHalo, string> = { ring: 'One ring', twin: 'Two rings', stars: 'Stars', laurel: 'Laurel' };
const cap = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

function Choice({ tone, halo, chosen, label, onPress }: {
  tone: CompanionTone;
  halo: CompanionHalo;
  chosen: boolean;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <PressScale
      onPress={() => {
        Touch.select();
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityState={{ checked: chosen }}
      accessibilityLabel={label}
      style={[styles.cell, {
        borderColor: chosen ? colors.accent : 'transparent',
        backgroundColor: chosen ? alpha(colors.accent, Tint.soft) : 'transparent',
      }]}
    >
      <CompanionAvatar size={FACE} tone={tone} halo={halo} animated={false} />
    </PressScale>
  );
}

export function CompanionLookOptions() {
  const { colors } = useTheme();
  const { tone, halo, setTone, setHalo } = useCompanionLook();

  return (
    <View>
      <View style={styles.hero} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <CompanionAvatar size={HERO} responds greets glow={0.7} />
      </View>
      <Text style={[styles.heading, { color: colors.textMuted }]}>Color</Text>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Companion color">
        {COMPANION_TONE_NAMES.map((name) => (
          <Choice key={name} tone={name} halo={halo} chosen={name === tone} label={cap(name)} onPress={() => {
            setTone(name);
            signalCompanion({ reaction: 'spin' });
          }} />
        ))}
      </View>
      <Text style={[styles.heading, { color: colors.textMuted }]}>Halo</Text>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Companion halo">
        {COMPANION_HALOS.map((name) => (
          <Choice key={name} tone={tone} halo={name} chosen={name === halo} label={HALO_NAMES[name]} onPress={() => {
            setHalo(name);
            signalCompanion({ reaction: 'cheer' });
          }} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', paddingVertical: Spacing['4'] },
  heading: { ...Type.line.medium.sm, marginTop: Spacing['4'], marginBottom: Spacing['2'] },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing['1.5'] },
  cell: { width: CELL, height: CELL, borderRadius: Radius.full, borderWidth: Stroke.line, alignItems: 'center', justifyContent: 'center' },
});
