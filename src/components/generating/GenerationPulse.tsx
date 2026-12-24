import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { LightFigure, type LightFigureName } from '@/components/light/LightFigure';
import { useLightSeen } from '@/components/light/useLightSeen';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';

/** What goes into a series, in the order it is told: the reader, Scripture, the words. */
const STORY: readonly LightFigureName[] = ['you', 'heart', 'book', 'writing'];
/** How long each picture stands, its arrival included (ms). It ends in the rest after the heart's second beat. */
const STANDS_MS = 4600;

/**
 * While a series is written, one handful of lights stands as one thing that goes
 * into it after another. It shows that work goes on, never how far it is or how
 * long is left. Where it can't move, such as under Reduce Motion or in Low Power
 * Mode, it stands as the writing.
 */
export function GenerationPulse({ color, active = true }: { color: string; active?: boolean }) {
  const { reducedMotion } = useAccessibleAnimation();
  const moving = useLightSeen() && active && !reducedMotion;
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!moving) return;
    const timer = setInterval(() => setStep((at) => at + 1), STANDS_MS);
    return () => clearInterval(timer);
  }, [moving]);

  return (
    <View testID="generation-pulse">
      <LightFigure name={moving ? STORY[step % STORY.length] : 'writing'} accent={color} />
    </View>
  );
}
