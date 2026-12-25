import {
  BREATH_BUTTON_CLEARANCE,
  BREATH_HALF_MS,
  BREATH_RESERVED_SIZE,
  reflectionCheckMode,
  shouldAnnounceReadingReady,
  shouldShowBreathGuide,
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

  it('breathes slowly, clear of the button below', () => {
    expect(BREATH_HALF_MS).toBe(4000);
    expect(BREATH_BUTTON_CLEARANCE).toBe(24);
    // The sheet of the narrowest phone, less its margins.
    expect(BREATH_RESERVED_SIZE).toBeLessThanOrEqual(272);
  });

  it('only offers the breath guide on the breath prayer breathe step', () => {
    expect(shouldShowBreathGuide('breath_prayer', 'breathe')).toBe(true);
    expect(shouldShowBreathGuide('breath_prayer', 'copy')).toBe(false);
    expect(shouldShowBreathGuide('inductive_oia', 'breathe')).toBe(false);
  });
});
