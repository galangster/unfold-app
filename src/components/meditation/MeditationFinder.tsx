import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { MagnifyingGlassIcon } from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { Input } from '@/components/ui/Input';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { IconSize, IconWeight, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { PAGE_FRAME } from '@/lib/adaptive-layout';
import { MEDITATIONS } from '@/lib/meditation/library';
import type { Meditation } from '@/lib/meditation/model';
import { searchMeditations } from '@/lib/meditation/search';
import { useMeditationChoices } from '@/lib/meditation/state';
import { useTheme } from '@/lib/theme';
import { MeditationRow } from './MeditationRow';

/** Every meditation, by what someone types: a feeling, a verse, a word. Before that, all of them, the saved ones first. */
export function MeditationFinder({ onClose, onChoose }: { onClose: () => void; onChoose: (meditation: Meditation) => void }) {
  const { colors } = useTheme();
  const { length, saved } = useMeditationChoices();
  const [typed, setTyped] = useState('');
  const found = useMemo(
    () => (typed.trim() ? searchMeditations(typed, MEDITATIONS) : [...MEDITATIONS].sort((a, b) => Number(saved.includes(b.id)) - Number(saved.includes(a.id)))),
    [saved, typed],
  );
  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]} testID="meditate-finder">
      <ScreenHeader onBack={onClose} backLabel="Close search">
        <Input
          autoFocus
          value={typed}
          onChangeText={setTyped}
          clearable
          onClear={() => setTyped('')}
          placeholder="A feeling, a verse, a word"
          accessibilityLabel="Find a meditation"
          autoCorrect={false}
          returnKeyType="search"
          icon={<MagnifyingGlassIcon size={IconSize.lg} color={colors.textMuted} weight={IconWeight.base} />}
          testID="meditate-search"
        />
      </ScreenHeader>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={[PAGE_FRAME, styles.list]}>
        {found.map((one, i) => (
          <MeditationRow key={one.id} meditation={one} length={length} saved={saved.includes(one.id)} first={i === 0} onPress={onChoose} />
        ))}
        {found.length ? null : (
          <Text style={[styles.none, { color: colors.textMuted }]}>Nothing by that name yet. Try a feeling, like worry or tired.</Text>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: Spacing['6'], paddingBottom: Spacing['16'] },
  none: { ...Type.read.text.base, paddingVertical: Spacing['6'] },
});
