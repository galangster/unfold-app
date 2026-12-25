import { create } from 'zustand';
import type { PersonalContextDraft } from './support-clarity';

/**
 * The open "What you shared" editor, with what was typed there and not saved yet.
 * It outlives the page: another group of settings, a turned iPad or a way back
 * must not drop a reader's words. In memory only, and Erase everything clears it.
 */
export const usePersonalContextEdit = create<{ typed: Partial<PersonalContextDraft> | null }>(() => ({ typed: null }));

export function clearPersonalContextEdit(): void {
  usePersonalContextEdit.setState({ typed: null });
}
