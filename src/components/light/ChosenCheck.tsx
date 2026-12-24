import { useState } from 'react';
import { DrawnCheck } from '@/components/motion/DrawnCheck';
import { IconSize } from '@/constants/spacing';

/** The check of a chosen row. It is drawn when the row is chosen, and simply there when it already was. */
export function ChosenCheck({ chosen, color }: { chosen: boolean; color: string }) {
  const [choice, setChoice] = useState({ chosen, times: 0 });
  if (choice.chosen !== chosen) setChoice({ chosen, times: choice.times + (chosen ? 1 : 0) });
  return <DrawnCheck visible={chosen} playKey={choice.times} size={IconSize.lg} color={color} />;
}
