/**
 * What a reader sees while their series is written: their own words, and
 * scripture to hold. Pure, so both can be tested without the screen.
 */
import { displayVerses, FEELINGS, sayFeeling } from '@/constants/feelings';
import { GROWTH_GOALS, HOPES } from '@/constants/growth-goals';
import type { UserProfile } from './store';
import { drawRotation, type CopyVariation } from './variation-bag';

const LONGEST_NAME = 20;
const MOST = 6;
/** About five lines, so a passage fits over the buttons on a small phone. */
const LONGEST_PASSAGE = 130;

/** For a reader who has not said how they feel: rest, hope and guidance suit any wait. */
const FOR_ANYONE = ['restless', 'hopeful', 'uncertain'].flatMap((id) => FEELINGS.find((feeling) => feeling.id === id)!.passages);

type WhatTheyShared = Partial<Pick<UserProfile, 'currentSituation' | 'spiritualSeeking' | 'growthGoals' | 'keyPeople'>>;

/**
 * The people a reader named and the answers they tapped. Nothing else they
 * wrote goes over the screen, whole or in part: it can be private.
 */
export function wordsForTheWait(shared: WhatTheyShared | null | undefined): string[] {
  if (!shared) return [];
  const names = (shared.keyPeople ?? []).map((person) => person.name.trim()).filter((name) => name && name.length <= LONGEST_NAME);
  const goals = GROWTH_GOALS.filter((goal) => shared.growthGoals?.includes(goal.value)).map((goal) => goal.label);
  // `wholeAnswer` puts what they tapped first, before any writing of their own.
  const tapped = (shared.spiritualSeeking ?? '').split(' — ')[0].split(', ');
  return [...new Set([...names, ...goals, ...HOPES.filter((hope) => tapped.includes(hope))])].slice(0, MOST);
}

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
