import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TextCap } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useScreenReaderEnabled } from '@/hooks/useScreenReaderEnabled';
import { Touch } from '@/lib/haptics';
import { BIBLE_STUDY_METHODS } from '@/constants/bible-study-methods';
import type { MethodExperience, Verse } from '@/lib/method-experience';
import type { SoapResponses } from '@/lib/store';
import { TooLong } from './kit/Stack';
import { LectioScreen } from './LectioScreen';
import { useStage } from './MethodChrome';
import { NarrativeScreen } from './NarrativeScreen';
import { PlainMethodPage } from './PlainMethodPage';
import { PoetryScreen } from './PoetryScreen';
import { ShapedScreen } from './ShapedScreen';

/**
 * A study method the reader moves by hand, or the same words as a plain page.
 * VoiceOver and text too large for one screen start on the plain page. Once the
 * reader picks one, or puts a hand on the page, it is kept while the screen is open.
 * Words that don't fit this window at any size are on the plain page only.
 */
export function MethodReader({ experience, reference, verses, onClose, onKeep }: {
  experience: MethodExperience;
  /** The day's passage, such as "Daniel 6:16-23". */
  reference: string;
  /** The same passage verse by verse. */
  verses: readonly Verse[];
  onClose: () => void;
  /** Puts what was written into the day's journal, again after every change. */
  onKeep?: (page: SoapResponses) => void;
}) {
  const { width, height, fontScale } = useWindowDimensions();
  const { short } = useStage();
  const { left, right } = useSafeAreaInsets();
  const screenReader = useScreenReaderEnabled();
  const { reducedMotion } = useAccessibleAnimation();
  const [picked, setPicked] = useState<'plain' | 'touch' | null>(null);
  // Asked again for every window, since a phone unfolds and a tablet turns.
  const room = `${width} ${height} ${fontScale}`;
  // Kept with its page, since words are measured before the effect below starts a new page over.
  const [tooLongIn, setTooLongIn] = useState<{ room: string; experience: MethodExperience } | null>(null);
  const tooLong = useCallback(() => setTooLongIn({ room, experience }), [experience, room]);
  const overflows = tooLongIn?.room === room && tooLongIn.experience === experience;
  const draft = useRef<readonly string[] | null>(null);
  const plain = overflows || (picked ? picked === 'plain' : screenReader || fontScale > (short ? TextCap.label : TextCap.control));
  const title = BIBLE_STUDY_METHODS[experience.method]?.name ?? '';

  useEffect(() => { setPicked(null); }, [experience]);
  const pick = (next: 'plain' | 'touch') => {
    Touch.tap();
    setPicked(next);
  };
  const close = () => {
    Touch.tap();
    onClose();
  };

  const between = { marginLeft: left, marginRight: right };
  if (plain) return <View style={[styles.fill, between]}><PlainMethodPage experience={experience} reference={reference} verses={verses} title={title} onClose={close} onTouch={overflows ? undefined : () => pick('touch')} /></View>;
  // Whether anything may move is decided as the screen opens, so it starts over when Reduce Motion changes.
  const screen = { title, reference, onClose: close, onPlain: () => pick('plain'), still: reducedMotion };
  const key = String(reducedMotion);
  const touch = () => {
    switch (experience.method) {
      case 'lectio_divina': return <LectioScreen key={key} experience={experience} {...screen} />;
      case 'poetry_psalms': return <PoetryScreen key={key} experience={experience} {...screen} />;
      case 'narrative_study': return <NarrativeScreen key={key} experience={experience} {...screen} />;
      default: return <ShapedScreen key={key} experience={experience} verses={verses} onKeep={onKeep} draft={draft} {...screen} />;
    }
  };
  return <View style={[styles.fill, between]} onTouchStart={() => setPicked((now) => now ?? 'touch')} testID="method-touch-page"><TooLong.Provider value={tooLong}>{touch()}</TooLong.Provider></View>;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
