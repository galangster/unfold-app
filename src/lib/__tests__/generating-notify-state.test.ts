import {
  getNotifyControlState,
  resolveNotifyRequestOutcome,
} from '../generating-notify-state';

describe('resolveNotifyRequestOutcome', () => {
  it('confirms the nudge once the token is registered', () => {
    expect(resolveNotifyRequestOutcome({ granted: true, registration: 'registered' })).toBe('confirmed');
  });

  it('does not promise a nudge when registration is unavailable', () => {
    expect(resolveNotifyRequestOutcome({ granted: true, registration: 'skipped' })).toBe('registration_unavailable');
  });

  it('reports a denied permission whatever the registration did', () => {
    expect(resolveNotifyRequestOutcome({ granted: false, registration: null })).toBe('denied');
    expect(resolveNotifyRequestOutcome({ granted: false, registration: 'registered' })).toBe('denied');
  });

  it('never promises a nudge when the token did not reach the backend', () => {
    expect(resolveNotifyRequestOutcome({ granted: true, registration: 'failed' })).toBe('registration_failed');
  });
});

describe('getNotifyControlState', () => {
  const base = {
    permission: 'unknown' as const,
    hasAskedPermission: false,
    isComplete: false,
    outcome: null,
  };

  it('tells the reader the permission is off instead of re-offering the same link', () => {
    const state = getNotifyControlState({
      ...base,
      permission: 'denied',
      hasAskedPermission: true,
      outcome: 'denied',
    });
    expect(state).toBe('denied');
    expect(state).not.toBe('link');
  });

  it('offers to tell the reader once it knows that notifications are off', () => {
    expect(getNotifyControlState(base)).toBe('none');
    expect(getNotifyControlState({ ...base, permission: 'denied' })).toBe('link');
  });

  it('confirms after the reader asked and was granted', () => {
    expect(
      getNotifyControlState({ ...base, permission: 'granted', hasAskedPermission: true, outcome: 'confirmed' }),
    ).toBe('confirmed');
  });

  it('never confirms on the permission alone while the token registration is still in flight', () => {
    // "Feel free to step away" during a stalled registration is the window
    // Jordan fell through: the POST then fails and no push ever comes.
    expect(
      getNotifyControlState({ ...base, permission: 'granted', hasAskedPermission: true, outcome: 'pending' }),
    ).toBe('pending');
    expect(
      getNotifyControlState({ ...base, permission: 'granted', hasAskedPermission: true, outcome: null }),
    ).not.toBe('confirmed');
  });

  it('holds the gentle note back while the mount-time registration is pending', () => {
    expect(getNotifyControlState({ ...base, permission: 'granted', outcome: 'pending' })).toBe('pending');
    expect(getNotifyControlState({ ...base, permission: 'granted', outcome: 'registration_failed' })).toBe(
      'registration-failed',
    );
  });

  it('shows the gentle note when notifications were already on', () => {
    expect(getNotifyControlState({ ...base, permission: 'granted' })).toBe('granted-note');
  });

  it('renders nothing once the devotional is complete', () => {
    expect(getNotifyControlState({ ...base, permission: 'granted', isComplete: true })).toBe('none');
    expect(getNotifyControlState({ ...base, permission: 'denied', isComplete: true })).toBe('none');
  });

  it('reports a failed registration and keeps the retry path', () => {
    expect(
      getNotifyControlState({
        ...base,
        permission: 'granted',
        hasAskedPermission: true,
        outcome: 'registration_failed',
      }),
    ).toBe('registration-failed');
  });

  it('reports an unavailable registration without promising a nudge', () => {
    expect(
      getNotifyControlState({
        ...base,
        permission: 'granted',
        hasAskedPermission: true,
        outcome: 'registration_unavailable',
      }),
    ).toBe('registration-unavailable');
  });
});
