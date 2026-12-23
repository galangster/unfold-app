import { LayoutAnimation } from 'react-native';
import { Duration } from '@/constants/animations';

/**
 * Eases the next change of layout, for screens that swap whole parts at once.
 * The system draws it, so the curve is its own ease-out, the closest it has to
 * `Ease.out`. Skipped when the reader asks for reduced motion.
 */
export function easeLayout(reducedMotion: boolean | null, duration: number = Duration.normal) {
  if (reducedMotion) return;
  const fade = { type: LayoutAnimation.Types.easeOut, property: LayoutAnimation.Properties.opacity };
  LayoutAnimation.configureNext({ duration, create: fade, update: { type: LayoutAnimation.Types.easeOut }, delete: fade });
}
