import {
  hasTodayScene,
  selectTodayCompletionAmbience,
  shouldShowCompletedEmberAmbience,
  stableHash,
  TODAY_COMPLETION_AMBIENCE_OPTIONS,
} from '../today-ambient-rive';

describe('today completed ambience gating', () => {
  it('shows the art only for a finished series, since an open one has its own sky', () => {
    expect(shouldShowCompletedEmberAmbience({ stateType: 'complete-today', hasReadToday: true })).toBe(false);
    expect(shouldShowCompletedEmberAmbience({ stateType: 'tomorrow-locked', hasReadToday: true })).toBe(false);
    expect(shouldShowCompletedEmberAmbience({ stateType: 'journey-complete', hasReadToday: false })).toBe(true);
    expect(shouldShowCompletedEmberAmbience({ stateType: 'reveal-ready', hasReadToday: true })).toBe(false);
    expect(shouldShowCompletedEmberAmbience({ stateType: 'unread', hasReadToday: false })).toBe(false);
  });

  it('keeps the picture on the day the series is finished', () => {
    expect(shouldShowCompletedEmberAmbience({ stateType: 'journey-complete', hasReadToday: true })).toBe(false);
  });

  it('never shows ambience without a finished series', () => {
    expect(shouldShowCompletedEmberAmbience({ stateType: 'complete-today', hasReadToday: false })).toBe(false);
    expect(shouldShowCompletedEmberAmbience({ stateType: 'empty', hasReadToday: false })).toBe(false);
    expect(shouldShowCompletedEmberAmbience({ stateType: 'preparing', hasReadToday: false })).toBe(false);
    expect(shouldShowCompletedEmberAmbience({ stateType: 'premium-paused', hasReadToday: false })).toBe(false);
  });

  it('randomizes completed-day ambience from a stable key', () => {
    const key = 'devotional-123:2026-06-15:1';
    const first = selectTodayCompletionAmbience({
      stateType: 'journey-complete',
      hasReadToday: false,
      selectionKey: key,
    });
    const second = selectTodayCompletionAmbience({
      stateType: 'journey-complete',
      hasReadToday: false,
      selectionKey: key,
    });

    expect(first).toBe(second);
    expect(TODAY_COMPLETION_AMBIENCE_OPTIONS).toContain(first);
  });

  it('rotates the native ember look plus the approved Rive scenes', () => {
    expect(TODAY_COMPLETION_AMBIENCE_OPTIONS).toContain('ember');
    expect(TODAY_COMPLETION_AMBIENCE_OPTIONS).toContain('campfire-rive');
    expect(TODAY_COMPLETION_AMBIENCE_OPTIONS).toContain('canopy-lights-rive');
    expect(TODAY_COMPLETION_AMBIENCE_OPTIONS).toContain('doors-rive');
    expect(TODAY_COMPLETION_AMBIENCE_OPTIONS).toContain('falling-stars-rive');
    expect(TODAY_COMPLETION_AMBIENCE_OPTIONS).toContain('golden-field-rive');
    expect(TODAY_COMPLETION_AMBIENCE_OPTIONS).toContain('lake-tree-rive');
    expect(TODAY_COMPLETION_AMBIENCE_OPTIONS).toContain('moon-lake-rive');
    expect(TODAY_COMPLETION_AMBIENCE_OPTIONS).toContain('reed-lake-rive');
    expect(TODAY_COMPLETION_AMBIENCE_OPTIONS).toContain('vineyard-rive');
    expect(TODAY_COMPLETION_AMBIENCE_OPTIONS).toContain('moon-stars-rive');
    expect(TODAY_COMPLETION_AMBIENCE_OPTIONS).toContain('mountain-river-rive');
    expect(TODAY_COMPLETION_AMBIENCE_OPTIONS).toContain('tree-rive');
    expect(TODAY_COMPLETION_AMBIENCE_OPTIONS).toContain('waterfall-rive');
    expect(TODAY_COMPLETION_AMBIENCE_OPTIONS).toContain('wind-leaves-rive');
  });

  it('falls back to embers when no stable key is available', () => {
    expect(selectTodayCompletionAmbience({
      stateType: 'journey-complete',
      hasReadToday: false,
      selectionKey: null,
    })).toBe('ember');
  });

  it('does not select Rive or embers for pre-completion states', () => {
    expect(selectTodayCompletionAmbience({
      stateType: 'reveal-ready',
      hasReadToday: false,
      selectionKey: 'anything',
    })).toBeNull();
  });

  it('uses a deterministic unsigned hash', () => {
    expect(stableHash('seeded-qa-devotional:2026-06-15:1')).toBe(3366417401);
  });
});

describe('hasTodayScene', () => {
  const keyFor = (wanted: (scene: string | null) => boolean) => Array.from({ length: 200 }, (_, i) => `series:${i}`).find((selectionKey) => (
    wanted(selectTodayCompletionAmbience({ stateType: 'journey-complete', hasReadToday: false, selectionKey }))
  )) ?? null;
  const moving = { stateType: 'journey-complete', hasReadToday: false, selectionKey: keyFor((scene) => scene !== 'ember'), reducedMotion: false, lowPower: false } as const;

  it('stands behind Today from the day after a series is finished', () => {
    expect(hasTodayScene(moving)).toBe(true);
    expect(hasTodayScene({ ...moving, hasReadToday: true })).toBe(false);
    expect(hasTodayScene({ ...moving, stateType: 'unread' })).toBe(false);
  });

  it('leaves the picture where the scene would be still or only embers', () => {
    expect(hasTodayScene({ ...moving, reducedMotion: true })).toBe(false);
    expect(hasTodayScene({ ...moving, lowPower: true })).toBe(false);
    expect(hasTodayScene({ ...moving, selectionKey: keyFor((scene) => scene === 'ember') })).toBe(false);
    expect(hasTodayScene({ ...moving, selectionKey: null })).toBe(false);
  });
});
