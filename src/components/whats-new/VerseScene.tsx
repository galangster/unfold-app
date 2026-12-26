import { useCallback, useEffect, useState } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { VerseLights, type WordsArea } from '@/components/light/VerseLights';
import { FIRST_RUN_SIGHTS, WELCOME_SIGHT } from '@/components/onboarding/first-run-sights';
import { readFor } from '@/components/onboarding/StoryPage';
import { TOUCHED_VERSES, verseAt } from '@/lib/answer-verses';
import { soundVerse } from '@/lib/first-run-sound';
import { Touch } from '@/lib/haptics';
import { useSceneSound, type SceneProps } from './scene';

const OPENS = 3400;

/** All of the Bible, one light for each verse. A finger finds one and it is read. */
export function VerseScene({ area, words, onSay }: SceneProps & { words: readonly WordsArea[] }) {
  const { width, height } = useWindowDimensions();
  const [found, setFound] = useState<number | null>(null);
  useSceneSound('hook');
  const read = useCallback((n: number) => {
    const verse = verseAt(n);
    if (!verse) return;
    setFound(n);
    Touch.lit();
    soundVerse();
    onSay({ title: verse.reference, line: verse.text });
  }, [onSay]);
  useEffect(() => {
    if (found === null) return;
    const over = setTimeout(() => {
      setFound(null);
      onSay(null);
    }, readFor(verseAt(found)?.text ?? ''));
    return () => clearTimeout(over);
  }, [found, onSay]);
  /** For VoiceOver, which can't feel its way over a field. */
  const another = useCallback(() => {
    const others = TOUCHED_VERSES.filter((n) => n !== found);
    read(others[Math.floor(Math.random() * others.length)]);
  }, [found, read]);
  const sight = {
    ...FIRST_RUN_SIGHTS.hook.sight,
    x: (area.x + area.width / 2) / width,
    y: (area.y + area.height / 2) / height,
  };
  return (
    <View style={StyleSheet.absoluteFill}>
      <VerseLights
        page="whats-new-bible"
        sight={sight}
        first={{ ...WELCOME_SIGHT, x: sight.x, y: sight.y }}
        lasts={OPENS}
        lit={found === null ? [] : [found]}
        words={words}
        among={TOUCHED_VERSES}
        onVerse={read}
      />
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel="A field of lights, one for each verse of the Bible"
        accessibilityHint="Reads one of them"
        accessibilityActions={Platform.OS === 'android' ? [{ name: 'activate' }] : undefined}
        onAccessibilityTap={another}
        onAccessibilityAction={another}
        pointerEvents="none"
        style={[styles.field, { left: area.x, top: area.y, width: area.width, height: area.height }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({ field: { position: 'absolute' } });
