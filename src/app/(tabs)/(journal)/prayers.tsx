import { JournalGate } from '@/components/journal/JournalGate';
import { PrayersPage } from '@/components/prayers/PrayersPage';
import type { TabGroup } from '@/lib/tab-stack-routes';

/** Every prayer in the journal, on one wall. Wherever it is opened, it stands behind the journal's lock. */
export default function PrayersScreen(props: { hostTab?: TabGroup } = {}) {
  return (
    <JournalGate withBack>
      <PrayersPage {...props} />
    </JournalGate>
  );
}
