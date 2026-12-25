import {
  BREATH_HALF_MS,
  reflectionCheckMode,
  shouldAnnounceReadingReady,
} from '../meaningful-motion';

describe('meaningful motion contracts', () => {
  it('announces ready only for a live preparing-to-readable transition', () => {
    expect(shouldAnnounceReadingReady(null, 'unread')).toBe(false);
    expect(shouldAnnounceReadingReady('unread', 'unread')).toBe(false);
    expect(shouldAnnounceReadingReady('preparing', 'unread')).toBe(true);
    expect(shouldAnnounceReadingReady('preparing', 'reveal-ready')).toBe(true);
    expect(shouldAnnounceReadingReady('preparing', 'complete-today')).toBe(false);
    expect(shouldAnnounceReadingReady('unread', 'complete-today')).toBe(false);
  });

  it('keeps a persisted reflection check static until a finished save matches', () => {
    expect(reflectionCheckMode({
      saveState: 'saved',
      hadPersistedResponse: true,
      finishRevision: null,
      savedRevision: null,
    })).toBe('static');

    expect(reflectionCheckMode({
      saveState: 'saved',
      hadPersistedResponse: true,
      finishRevision: null,
      savedRevision: 4,
    })).toBe('hidden');

    expect(reflectionCheckMode({
      saveState: 'saved',
      hadPersistedResponse: false,
      finishRevision: 4,
      savedRevision: 4,
    })).toBe('draw');

    expect(reflectionCheckMode({
      saveState: 'error',
      hadPersistedResponse: true,
      finishRevision: 4,
      savedRevision: 3,
    })).toBe('hidden');
  });

  it('breathes slowly', () => {
    expect(BREATH_HALF_MS).toBe(4000);
  });
});
