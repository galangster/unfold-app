import { useCrisisMentions } from '@/hooks/useCrisisMentions';
import { namesCrisis } from '@/lib/crisis-words';
import { CrisisResourcesCard } from './CrisisResourcesCard';

/**
 * The crisis card, shown while the reader's own words name suicide, self-harm,
 * abuse or sexual assault. Pass every field they wrote; suggestions they tapped are not
 * theirs. It never blocks writing, saving or moving on.
 */
export function CrisisHelp({ words }: { words: string | readonly (string | null | undefined)[] }) {
  const text = typeof words === 'string' ? words : words.filter(Boolean).join('\n');
  const crisis = useCrisisMentions(text);
  return namesCrisis(crisis) ? <CrisisResourcesCard crisis={crisis} /> : null;
}
