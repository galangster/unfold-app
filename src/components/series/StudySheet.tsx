import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { StudyBookList } from '@/components/onboarding/StudyBookList';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { OptionCard } from '@/components/ui/OptionCard';
import { Sheet } from '@/components/ui/Sheet';
import { BIBLICAL_CHARACTERS, DEVOTIONAL_TYPES, type DevotionalType } from '@/constants/devotional-types';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { Touch } from '@/lib/haptics';
import { NEEDS_SUBJECT } from '@/lib/new-series';
import { useTheme } from '@/lib/theme';

export interface Study { type: DevotionalType; subject?: string }

const PEOPLE = [
  { title: 'Old Testament', testament: 'ot' },
  { title: 'New Testament', testament: 'nt' },
] as const;

/** For a reader who would rather study something than walk toward a word: what kind, and then which book or who. */
export function StudySheet({ visible, onClose, onChoose }: { visible: boolean; onClose: () => void; onChoose: (study: Study) => void }) {
  const { colors } = useTheme();
  const [type, setType] = useState<DevotionalType>();
  const [subject, setSubject] = useState<string>();
  const [asksWho, setAsksWho] = useState(false);
  const needsSubject = type !== undefined && NEEDS_SUBJECT.includes(type);
  const people = type === 'character_study';
  const title = asksWho ? (people ? 'Who would you like to study?' : 'Which book?') : 'What would you like to study?';

  // It slides away before the page goes on.
  const chosen = useRef<Study | null>(null);
  const goOn = (dismiss: () => void) => {
    if (!type) return;
    if (needsSubject && !asksWho) {
      Touch.tap();
      setAsksWho(true);
    } else if (!needsSubject || subject) {
      Touch.press();
      chosen.current = { type, subject: needsSubject ? subject : undefined };
      dismiss();
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={() => { if (chosen.current) onChoose(chosen.current); else onClose(); }}
      bottomPadding={Spacing[4]}
      footer={(dismiss) => (
        <View>
          <Button size="hero" haptic={false} label="Continue" disabled={asksWho ? !subject : !type} onPress={() => goOn(dismiss)} />
          {asksWho && <Button variant="ghost" quiet label="Back" onPress={() => { setAsksWho(false); setSubject(undefined); }} />}
        </View>
      )}
    >
      <Text accessibilityRole="header" style={[Typography.sheetTitle, styles.title, { color: colors.text }]}>{title}</Text>
      {!asksWho ? (
        <View style={styles.list}>
          {DEVOTIONAL_TYPES.map((kind) => (
            <OptionCard key={kind.id} label={kind.name} description={kind.description} selected={type === kind.id} onPress={() => { setType(kind.id); setSubject(undefined); }} />
          ))}
        </View>
      ) : people ? PEOPLE.map((part) => (
        <View key={part.testament} style={styles.part}>
          <Text accessibilityRole="header" style={[Typography.sectionHeader, { color: colors.text }]}>{part.title}</Text>
          <View style={styles.people}>
            {BIBLICAL_CHARACTERS.filter((person) => person.testament === part.testament).map((person) => (
              <OptionCard key={person.name} compact label={person.name} description={person.description} selected={subject === person.name} onPress={() => setSubject(person.name)} />
            ))}
          </View>
        </View>
      )) : <StudyBookList selected={subject} onSelect={setSubject} colors={colors} />}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { marginBottom: Spacing[5] },
  list: { gap: Spacing['2.5'], paddingBottom: Spacing[5] },
  part: { gap: Spacing['2.5'], paddingBottom: Spacing[5] },
  people: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing['2.5'] },
});
