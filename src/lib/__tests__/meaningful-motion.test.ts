import {
  BREATH_BUTTON_CLEARANCE,
  BREATH_PEAK_SCALE,
  BREATH_RESERVED_SIZE,
  BREATH_RING_SIZE,
  BREATH_RING_SIZES,
  breathCueFromPhaseDelta,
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

  it('keeps every concentric breath ring inside reserved peak bounds', () => {
    expect(BREATH_RING_SIZES).toHaveLength(3);
    expect(BREATH_RESERVED_SIZE).toBe(Math.ceil(BREATH_RING_SIZE * BREATH_PEAK_SCALE));
    expect(BREATH_BUTTON_CLEARANCE).toBe(24);
    for (const size of BREATH_RING_SIZES) {
      expect(Math.ceil(size * BREATH_PEAK_SCALE)).toBeLessThanOrEqual(BREATH_RESERVED_SIZE);
    }
  });

  it('maps one shared phase clock to inhale and exhale cues', () => {
    expect(breathCueFromPhaseDelta(1.08, 1)).toBe('in');
    expect(breathCueFromPhaseDelta(1, 1.08)).toBe('out');
    expect(breathCueFromPhaseDelta(1.08, 1.08)).toBeNull();
    expect(breathCueFromPhaseDelta(1, null)).toBeNull();
  });

  it('only offers the breath guide on the breath prayer breathe step', () => {
    expect(shouldShowBreathGuide('breath_prayer', 'breathe')).toBe(true);
    expect(shouldShowBreathGuide('breath_prayer', 'copy')).toBe(false);
    expect(shouldShowBreathGuide('inductive_oia', 'breathe')).toBe(false);
  });
});
