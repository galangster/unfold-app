import { requireOptionalNativeModule } from 'expo-modules-core';
import type { Beat, Score } from '@/constants/touch';

/** `UnfoldTouchModule.swift`, which plays written touches. */
export interface UnfoldTouch {
  bump(kind: string, strength: number): void;
  play(taps: readonly Beat[], swell: NonNullable<Score['swell']>, edge: number): void;
  hold(strength: number, edge: number): void;
  letGo(): void;
  still(): void;
}

/** Null on Android and in a build made before it. */
export const unfoldTouch = requireOptionalNativeModule<UnfoldTouch>('UnfoldTouch');
