import { Alert, type AlertButton } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';

import { useStartNewSeries } from '../useStartNewSeries';

const calls: string[] = [];
const mockReplace = jest.fn((href: unknown) => { calls.push(`replace ${JSON.stringify(href)}`); });
const mockArchive = jest.fn(() => { calls.push('archive'); });
const mockAbandon = jest.fn(() => { calls.push('abandon intent'); });
const mockGate = jest.fn(() => true);
let mockRequestId: string | null;
let mockInflight: { jobId: string; submittedAt: number; leftForHome?: boolean; superseded?: boolean } | null;
let mockState: {
  user: { hasCompletedOnboarding: boolean } | null;
  devotionals: { id: string; days: unknown[] }[];
  currentDevotionalId: string | null;
  generationSession: { status: string };
  archiveCurrentDevotional: () => void;
};

jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock('@/lib/store', () => ({ useUnfoldStore: { getState: () => mockState } }));
jest.mock('@/lib/inflight-generation-job', () => ({ readInflightGenerationJob: () => mockInflight }));
jest.mock('@/lib/initial-generation-request', () => ({ readInitialGenerationRequestId: () => mockRequestId }));
jest.mock('@/lib/auto-trial-intent', () => ({
  readAutoTrialIntent: () => null,
  abandonPurchasedIntentBeforeNewSeries: () => mockAbandon(),
}));

const NEW_SERIES_INTAKE = { pathname: '/new-series', params: {} };

function start(feeling?: string) {
  const { result } = renderHook(() => useStartNewSeries(mockGate, feeling));
  act(() => result.current());
}

function lastAlertButton(text: string): AlertButton {
  const buttons = (jest.mocked(Alert.alert).mock.lastCall?.[2] ?? []) as AlertButton[];
  const button = buttons.find((candidate) => candidate.text === text);
  if (!button) throw new Error(`No "${text}" button`);
  return button;
}

describe('useStartNewSeries', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    calls.length = 0;
    mockGate.mockReturnValue(true);
    mockRequestId = null;
    mockInflight = null;
    mockState = {
      user: { hasCompletedOnboarding: true },
      devotionals: [],
      currentDevotionalId: null,
      generationSession: { status: 'idle' },
      archiveCurrentDevotional: mockArchive,
    };
  });

  it('opens the new-series intake at its theme step when no series is current', () => {
    start();
    expect(mockGate).toHaveBeenCalledTimes(1);
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(calls).toEqual(['abandon intent', `replace ${JSON.stringify(NEW_SERIES_INTAKE)}`]);
  });

  it('carries the word the reader picked into the intake', () => {
    start('weary');
    expect(mockReplace).toHaveBeenCalledWith({
      ...NEW_SERIES_INTAKE,
      params: { ...NEW_SERIES_INTAKE.params, feeling: 'weary' },
    });
  });

  it('stops when the creation gate declines', () => {
    mockGate.mockReturnValue(false);
    start();
    expect(calls).toEqual([]);
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('explains the pause and records the replacement only on confirmation', () => {
    mockState.devotionals = [{ id: 'series-1', days: [{}] }];
    mockState.currentDevotionalId = 'series-1';
    start();
    expect(Alert.alert).toHaveBeenCalledWith(
      'Start a new series?',
      'This one pauses. You can come back to it.',
      expect.any(Array),
      expect.any(Object),
    );
    expect(lastAlertButton('Cancel').style).toBe('cancel');
    expect(calls).toEqual([]);

    act(() => lastAlertButton('Start').onPress?.());
    expect(calls).toEqual(['archive', 'abandon intent', `replace ${JSON.stringify(NEW_SERIES_INTAKE)}`]);
  });

  it('asks nothing about a series that was read to its end, and leaves it as it is', () => {
    const read = { id: 'series-1', totalDays: 2, currentDay: 2, days: [1, 2].map((dayNumber) => ({ dayNumber, isRead: true })) };
    mockState.devotionals = [read];
    mockState.currentDevotionalId = 'series-1';
    start();
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(calls).toEqual(['abandon intent', `replace ${JSON.stringify(NEW_SERIES_INTAKE)}`]);
  });

  it('does not replace a different series selected during the confirmation', () => {
    mockState.currentDevotionalId = 'series-1';
    start();
    mockState.currentDevotionalId = 'series-2';
    act(() => lastAlertButton('Start').onPress?.());
    expect(calls).toEqual([]);
  });

  it('resumes a first series that is still being prepared instead of starting another', () => {
    mockRequestId = 'initial-request-1';
    mockState.generationSession = { status: 'generating' };
    start();
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(calls).toEqual([`replace ${JSON.stringify('/generating')}`]);
  });

  it('resumes a series that is still generating instead of starting the intake over it', () => {
    mockInflight = { jobId: 'job-1', submittedAt: 1, leftForHome: true };
    mockState.devotionals = [{ id: 'series-1', days: [{}] }];
    mockState.currentDevotionalId = 'series-1';
    start();
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(calls).toEqual([`replace ${JSON.stringify('/generating')}`]);
  });

  it('still starts the intake over a superseded job', () => {
    mockInflight = { jobId: 'job-1', submittedAt: 1, superseded: true };
    start();
    expect(calls).toEqual(['abandon intent', `replace ${JSON.stringify(NEW_SERIES_INTAKE)}`]);
  });

  it('sends a reader who has not finished onboarding to onboarding, before any gate', () => {
    mockState.user = null;
    start();
    expect(mockGate).not.toHaveBeenCalled();
    expect(calls).toEqual([`replace ${JSON.stringify('/onboarding')}`]);
  });
});
