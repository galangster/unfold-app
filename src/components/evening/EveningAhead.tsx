import { useEveningAhead } from '@/hooks/useEveningAhead';

/** `useEveningAhead` in a part of its own, so a save of the journal draws nothing on Today again. */
export function EveningAhead({ focused }: { focused: boolean }) {
  useEveningAhead(focused);
  return null;
}
