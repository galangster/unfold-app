/**
 * What a reader says on a question they can answer by tapping, by writing, or both.
 *
 * The tapped answers and the written words are kept apart while the question is
 * open, so coming back shows each where it was given. They are joined only when
 * something needs the whole answer.
 */

export type PickedAnswers = { aspiration: string[]; spiritualSeeking: string[] };

export type PickableStepId = keyof PickedAnswers;

type AnswersWithPicks = {
  aspiration: string;
  spiritualSeeking: string;
  picks: PickedAnswers;
};

export const NO_PICKS: PickedAnswers = { aspiration: [], spiritualSeeking: [] };

export function isPickableStepId(stepId: string): stepId is PickableStepId {
  return stepId === 'aspiration' || stepId === 'spiritualSeeking';
}

/** A tapped answer goes on when it is off, and off when it is on. */
export function togglePick(picks: PickedAnswers, stepId: PickableStepId, pick: string): PickedAnswers {
  const current = picks[stepId];
  const next = current.includes(pick) ? current.filter((other) => other !== pick) : [...current, pick];
  return { ...picks, [stepId]: next };
}

/** The whole answer: "Less anxiety, Trusting more — I want to sleep again." */
export function wholeAnswer(answers: AnswersWithPicks, stepId: PickableStepId): string {
  const written = answers[stepId].trim();
  return [answers.picks[stepId].join(', '), written].filter(Boolean).join(' — ');
}

/** What this reader hopes for. The first run asks it once, before the first reading. */
export function hopeOf(answers: AnswersWithPicks): string {
  return wholeAnswer(answers, 'spiritualSeeking') || wholeAnswer(answers, 'aspiration');
}

/** Ways to begin "Tell me about yourself", for a reader who does not know where to start. */
export const ABOUT_ME_OPENERS: readonly { label: string; sentence: string }[] = [
  { label: 'I’m a parent', sentence: 'I’m a parent.' },
  { label: 'I’m married', sentence: 'I’m married.' },
  { label: 'I’m single', sentence: 'I’m single.' },
  { label: 'I’m a student', sentence: 'I’m a student.' },
  { label: 'Work is a lot', sentence: 'Work is a lot right now.' },
  { label: 'I care for someone', sentence: 'I care for someone who needs me.' },
  { label: 'I’m new to faith', sentence: 'I’m new to faith.' },
];

/** Adds an opener after what is written, or takes it back out. One that does not fit is not added. */
export function toggleOpener(text: string, sentence: string, maxLength: number): string {
  if (!text.includes(sentence)) {
    const written = text.trimEnd();
    const next = `${written}${written ? ' ' : ''}${sentence} `;
    return next.length > maxLength ? text : next;
  }
  const at = text.indexOf(sentence);
  const before = text.slice(0, at);
  const after = text.slice(at + sentence.length).replace(/^ /, '');
  return after ? `${before}${after}` : before.trimEnd();
}
