/** The scripture a reader holds while their series is written. Pure, so it can be tested without the screen. */
import { displayVerses, FEELINGS, sayFeeling } from '@/constants/feelings';
import type { UserProfile } from './store';
import { drawRotation, type CopyVariation } from './variation-bag';

/** About five lines, so a passage fits over the buttons on a small phone. */
const LONGEST_PASSAGE = 130;

/** For a reader who has not said how they feel: rest, hope and guidance suit any wait. */
const FOR_ANYONE = ['restless', 'hopeful', 'uncertain'].flatMap((id) => FEELINGS.find((feeling) => feeling.id === id)!.passages);

type WhatTheyShared = Partial<Pick<UserProfile, 'currentSituation'>>;

/** Passages to hold one at a time: for the feeling the reader picked, or else for anyone who waits. */
export function passagesForTheWait(
  shared: WhatTheyShared | null | undefined,
  variation: CopyVariation,
): { reference: string; text: string }[] {
  const lines = (shared?.currentSituation ?? '').split('\n').map((line) => line.trim());
  const picked = FEELINGS.find((feeling) => lines.includes(sayFeeling(feeling)));
  const drawn = drawRotation(picked?.passages ?? FOR_ANYONE, variation, 'wait-passage').map((passage) => ({
    reference: passage.reference,
    text: displayVerses(passage).map((verse) => verse.text).join(' '),
  }));
  return drawn.filter((passage) => passage.text.length <= LONGEST_PASSAGE);
}
