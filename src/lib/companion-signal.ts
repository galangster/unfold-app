/**
 * How the rest of the app reaches the companion. A saved prayer, a finished
 * series or a finger on its face is something it can answer, wherever it is
 * standing.
 */
import { useEffect, useRef } from 'react';
import type { CompanionForm } from './companion-forms';
import type { CompanionMood, CompanionReaction } from './companion-life';

export interface CompanionSignal {
  reaction?: CompanionReaction;
  /** Becomes this for a while, and then itself again. */
  form?: CompanionForm;
  mood?: CompanionMood;
  holdMs?: number;
  /** Which side a finger came from, -1 to 1. */
  fromX?: number;
}

type Listener = (signal: CompanionSignal) => void;
const listeners = new Set<Listener>();

export function signalCompanion(signal: CompanionSignal): void {
  for (const listener of [...listeners]) listener(signal);
}

export function useCompanionSignal(enabled: boolean, onSignal: Listener): void {
  const latest = useRef(onSignal);
  latest.current = onSignal;
  useEffect(() => {
    if (!enabled) return;
    const listener: Listener = (signal) => latest.current(signal);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, [enabled]);
}
