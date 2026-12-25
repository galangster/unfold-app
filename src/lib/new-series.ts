import type { DevotionalType, ThemeCategory } from '@/constants/devotional-types';
import { addFeeling, isPickedWord } from '@/constants/feelings';
import { ensureInitialGenerationRequestId } from '@/lib/initial-generation-request';
import { canSaveLifeContext, hasLifeContextAnswer } from '@/lib/life-context';
import { logger } from '@/lib/logger';
import type { DevotionalLength } from '@/lib/series-length';
import { flushUnfoldStorePersistAsync, useUnfoldStore, type UserProfile } from '@/lib/store';

/** Everything someone can say about a series they are about to begin. */
export interface NewSeriesAnswers {
  theme?: ThemeCategory;
  type?: DevotionalType;
  /** The book or the person a study is about. */
  subject?: string;
  situation: string;
  /** The one question asked back, once it is answered. */
  answered?: { question: string; answer: string };
  days: DevotionalLength;
  minutes: UserProfile['readingDuration'];
}

/** Kinds of study that are about one book or one person. */
export const NEEDS_SUBJECT: readonly DevotionalType[] = ['book_study', 'character_study'];

/**
 * Keeps the answers and asks for the series. Resolves once they are on disk where they can be,
 * so an app that stops right after still knows what was asked for. What belongs
 * to one series is overwritten even when it is empty: "Just guide me" after a
 * book study must not write that study again.
 */
export async function requestNewSeries(answers: NewSeriesAnswers): Promise<boolean> {
  const state = useUnfoldStore.getState();
  const { user } = state;
  if (!user) return false;
  const saved = user.currentSituation ?? '';
  // A word from the feelings page that was left as it came is no new account of
  // their life, so it joins the saved one. A blank answer leaves it as it is.
  const said = isPickedWord(answers.situation) ? addFeeling(saved, answers.situation) : answers.situation;
  state.updateUser({
    currentSituation: hasLifeContextAnswer(answers.situation) && canSaveLifeContext(said) ? said : saved,
    emotionalState: '',
    faithImpact: '',
    spiritualSeeking: '',
    selectedTheme: answers.theme,
    selectedType: answers.type,
    selectedStudySubject: answers.subject,
    devotionalLength: answers.days,
    readingDuration: answers.minutes,
    upcomingEvent: undefined,
    diagnosticAnswers: answers.answered ? [answers.answered] : undefined,
    mirrorWorkingRead: undefined,
    mirrorCorrection: undefined,
  });
  if (state.lifeContextDraft === answers.situation) state.setLifeContextDraft(null);
  state.setNewSeriesLifeDraft(null);
  ensureInitialGenerationRequestId();
  // The series can be written from what is in memory, so a full disk doesn't stop it.
  await flushUnfoldStorePersistAsync().catch((error) => logger.warn('[new-series] answers are not on disk', error));
  return true;
}
