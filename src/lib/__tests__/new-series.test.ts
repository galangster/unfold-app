const mockFlush = jest.fn(async () => undefined);
const mockRequest = jest.fn();
let mockState: { user: Record<string, unknown> | null } & Record<string, unknown>;
jest.mock('@/lib/store', () => ({ useUnfoldStore: { getState: () => mockState }, flushUnfoldStorePersistAsync: () => mockFlush() }));
jest.mock('@/lib/logger', () => ({ logger: { warn: jest.fn() } }));
jest.mock('@/lib/initial-generation-request', () => ({ ensureInitialGenerationRequestId: () => mockRequest() }));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { FEELINGS, sayFeeling } from '@/constants/feelings';
import { requestNewSeries, type NewSeriesAnswers } from '@/lib/new-series';
/* eslint-enable import/first */

const answers: NewSeriesAnswers = { theme: 'rest', situation: 'A new job', days: 14, minutes: 15 };
const updateUser = jest.fn();
beforeEach(() => {
  jest.clearAllMocks();
  mockState = {
    user: { currentSituation: 'Working nights.', selectedTheme: 'hope', selectedType: 'book_study', selectedStudySubject: 'Ruth' },
    lifeContextDraft: null, updateUser, setLifeContextDraft: jest.fn(), setNewSeriesLifeDraft: jest.fn(),
  };
});

it('keeps the answers, asks for a new series, and only then goes on', async () => {
  mockFlush.mockImplementationOnce(async () => {
    expect(updateUser).toHaveBeenCalled();
    expect(mockRequest).toHaveBeenCalled();
  });
  expect(await requestNewSeries(answers)).toBe(true);
  expect(mockFlush).toHaveBeenCalledTimes(1);
  expect(updateUser.mock.calls[0][0]).toMatchObject({ currentSituation: 'A new job', selectedTheme: 'rest', devotionalLength: 14, readingDuration: 15 });
  expect(mockState.setNewSeriesLifeDraft).toHaveBeenCalledWith(null);
});

it('leaves nothing of the last series behind', async () => {
  await requestNewSeries({ ...answers, theme: undefined });
  const saved = updateUser.mock.calls[0][0];
  for (const field of ['emotionalState', 'faithImpact', 'spiritualSeeking']) expect(saved[field]).toBe('');
  for (const field of ['selectedTheme', 'selectedType', 'selectedStudySubject', 'upcomingEvent', 'diagnosticAnswers', 'mirrorWorkingRead', 'mirrorCorrection']) {
    expect(field in saved && saved[field] === undefined).toBe(true);
  }
});

it('keeps what they told before when they skip, and when they write too much to save', async () => {
  await requestNewSeries({ ...answers, situation: '  ' });
  await requestNewSeries({ ...answers, situation: 'x'.repeat(7000) });
  for (const [saved] of updateUser.mock.calls) expect(saved.currentSituation).toBe('Working nights.');
});

it('adds a word picked on the feelings page to what they told before', async () => {
  const weary = sayFeeling(FEELINGS.find(({ id }) => id === 'weary')!);
  await requestNewSeries({ ...answers, situation: weary });
  expect(updateUser.mock.calls[0][0].currentSituation).toContain('Working nights.');
  expect(updateUser.mock.calls[0][0].currentSituation).toContain(weary);
});

it('sends the question asked back with its answer', async () => {
  await requestNewSeries({ ...answers, answered: { question: 'What would it cost?', answer: 'Being needed' } });
  expect(updateUser.mock.calls[0][0].diagnosticAnswers).toEqual([{ question: 'What would it cost?', answer: 'Being needed' }]);
});

it('goes on when the disk is full', async () => {
  mockFlush.mockRejectedValueOnce(new Error('full'));
  expect(await requestNewSeries(answers)).toBe(true);
});

it('does nothing for nobody', async () => {
  mockState.user = null;
  expect(await requestNewSeries(answers)).toBe(false);
  expect(mockRequest).not.toHaveBeenCalled();
});
