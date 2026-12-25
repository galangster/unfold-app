import { createContext, useContext } from 'react';

/**
 * True for whatever stands under the journal's lock. A sheet is a window of its
 * own above every page, so it has to hide itself: `SheetFrame` does.
 */
export const Covered = createContext(false);

export const useIsCovered = () => useContext(Covered);
