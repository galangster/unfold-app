/**
 * CompanionLookOptions — the companion's shape and color, and its halo. The
 * choices are the companion itself, so what is tapped is what appears.
 */
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { alpha, PressScale } from '@/components/ui';
import { CompanionAvatar } from '@/components/companion/CompanionAvatar';
import { CompanionShaper } from '@/components/companion/CompanionShaper';
import { Radius } from '@/constants/radius';
import { Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { Type } from '@/constants/typography';
import { COMPANION_FORM_SHAPES } from '@/lib/companion-forms';
import { COMPANION_HALOS, COMPANION_SHAPE_LABELS, useCompanionLook, type CompanionHalo } from '@/lib/companion-look';
import { signalCompanion } from '@/lib/companion-signal';
import { Touch } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';

const HERO = 104;
const FACE = 40;
const CELL = 48;

const HALO_NAMES: Record<CompanionHalo, string> = { ring: 'One ring', twin: 'Two rings', stars: 'Stars', laurel: 'Laurel' };

export function CompanionLookOptions({ inset }: { inset?: number }) {
  const { colors } = useTheme();
  const { shape, halo, setHalo } = useCompanionLook();

  return (
    <View>
      <CompanionShaper size={HERO} inset={inset} />
      <Text style={[styles.heading, { color: colors.textMuted }]}>Halo</Text>
      {COMPANION_FORM_SHAPES[shape].halo ? (
        <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Companion halo">
          {COMPANION_HALOS.map((name) => (
            <PressScale
              key={name}
              onPress={() => {
                Touch.select();
                setHalo(name);
                signalCompanion({ reaction: 'cheer' });
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: name === halo }}
              accessibilityLabel={HALO_NAMES[name]}
              style={[styles.cell, {
                borderColor: name === halo ? colors.accent : 'transparent',
                backgroundColor: name === halo ? alpha(colors.accent, Tint.soft) : 'transparent',
              }]}
            >
              <CompanionAvatar size={FACE} halo={name} animated={false} />
            </PressScale>
          ))}
        </View>
      ) : (
        // As tall as the choices, so nothing moves under the finger that changes the shape.
        <View style={styles.none}>
          <Text style={[styles.note, { color: colors.textMuted }]}>{COMPANION_SHAPE_LABELS[shape]} shines without a halo.</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { ...Type.line.medium.sm, marginTop: Spacing['4'], marginBottom: Spacing['2'] },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing['1.5'] },
  none: { minHeight: CELL, justifyContent: 'center' },
  note: { ...Type.line.text.sm },
  cell: { width: CELL, height: CELL, borderRadius: Radius.full, borderWidth: Stroke.line, alignItems: 'center', justifyContent: 'center' },
});
