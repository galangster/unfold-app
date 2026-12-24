import { useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { TextCap } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useScreenReaderEnabled } from '@/hooks/useScreenReaderEnabled';
import { Touch } from '@/lib/haptics';
import { METHOD_NAMES, type MethodExperience } from '@/lib/method-experience';
import { LectioScreen } from './LectioScreen';
import { useStage } from './MethodChrome';
import { NarrativeScreen } from './NarrativeScreen';
import { PlainMethodPage } from './PlainMethodPage';
import { PoetryScreen } from './PoetryScreen';

/**
 * A study method the reader moves by hand, or the same words as a plain page.
 * VoiceOver and text too large for one screen start on the plain page. Once the
 * reader picks one, or puts a hand on the page, it is kept while the screen is open.
 */
export function MethodReader({ experience, reference, onClose }: {
  experience: MethodExperience;
  /** The day's passage, such as "Daniel 6:16-23". */
  reference: string;
  onClose: () => void;
}) {
  const { fontScale } = useWindowDimensions();
  const { short } = useStage();
  const screenReader = useScreenReaderEnabled();
  const { reducedMotion } = useAccessibleAnimation();
  const [picked, setPicked] = useState<'plain' | 'touch' | null>(null);
  const plain = picked ? picked === 'plain' : screenReader || fontScale > (short ? TextCap.label : TextCap.control);
  const title = METHOD_NAMES[experience.method].title;

  useEffect(() => setPicked(null), [experience]);
  const pick = (next: 'plain' | 'touch') => {
    Touch.tap();
    setPicked(next);
  };
  const close = () => {
    Touch.tap();
    onClose();
  };

  if (plain) return <PlainMethodPage experience={experience} reference={reference} title={title} onClose={close} onTouch={() => pick('touch')} />;
  // Whether anything may move is decided as the screen opens, so it starts over when Reduce Motion changes.
  const screen = { title, reference, onClose: close, onPlain: () => pick('plain'), still: reducedMotion };
  const key = String(reducedMotion);
  const touch = () => {
    switch (experience.method) {
      case 'lectio_divina': return <LectioScreen key={key} experience={experience} {...screen} />;
      case 'poetry_psalms': return <PoetryScreen key={key} experience={experience} {...screen} />;
      case 'narrative_study': return <NarrativeScreen key={key} experience={experience} {...screen} />;
    }
  };
  return <View style={styles.fill} onTouchStart={() => setPicked((now) => now ?? 'touch')} testID="method-touch-page">{touch()}</View>;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
