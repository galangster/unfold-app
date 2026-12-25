import { useEffect } from 'react';
import { create } from 'zustand';
import type { TabGroup } from '@/lib/tab-stack-routes';

/** Where a place in the lamp leads from the words on the page now, said in a few words over its name. */
export interface Lead { line: string; go: () => void }
export type Leads = Partial<Record<'(today)' | '(bible)' | '(ask)' | '(journal)', Lead>>;

const NONE: Leads = {};
export const useLampLeads = create<{ leads: Leads }>(() => ({ leads: NONE }));

/** While this page is in front, the lamp's places lead on from it. Pass the same object until one of them changes. */
export function useLeadsFrom(leads: Leads, inFront: boolean): void {
  useEffect(() => {
    if (!inFront) return;
    useLampLeads.setState({ leads });
    // The page that came in front may have told its own already.
    return () => { if (useLampLeads.getState().leads === leads) useLampLeads.setState({ leads: NONE }); };
  }, [inFront, leads]);
}

/** The reading that opened a chapter of the Bible, so that the chapter can lead back to it. */
interface ReadingBehind { devotionalId: string; dayNumber: number; tab: TabGroup; bookId: number; chapter: number }

/** In memory only. The reading forgets it as it comes back in front. */
export const useReadingBehind = create<{ reading: ReadingBehind | null }>(() => ({ reading: null }));
