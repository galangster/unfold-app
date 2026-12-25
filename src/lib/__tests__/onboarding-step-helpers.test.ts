import {
  FIRST_RUN_SKIP_STEP_IDS,
  buildOnboardingSampleGenerationRequest,
  formatDateOnly,
  formatDateOnlyForDisplay,
  getContextualSituationChips,
  getFilteredOnboardingSteps,
  getInitialOnboardingStepId,
  getOnboardingStepLayoutMode,
  isFullScreenOnboardingStepType,
  resolveOnboardingBackTarget,
  resolveOnboardingResumeStep,
  resolveQuickDateChip,
  addKeyPerson,
  KEY_PEOPLE_MAX_COUNT,
  keyPeopleCapMessage,
  keyPersonChipAccessibility,
  keyPersonChipLabel,
  keyPersonRowLabel,
  removeKeyPerson,
  renameKeyPerson,
  shapeKeyPeople,
  withKeyPersonIds,
  type KeyPersonRow,
  shapeUpcomingEvent,
  canStepShowContinue,
  shouldShowOnboardingContinue,
  shouldStartOnboardingSampleGeneration,
} from '../onboarding-step-helpers';

const FIRST_RUN_STEP_IDS = [
  'hook',
  'solution',
  'unfoldIntro',
  'name',
  'aboutMe',
  'stylePreferences1',
  'lifeStage',
  'stylePreferences2',
  'contentDepth',
  'relationshipWithGod',
  'bibleFrequency',
  'shockStat',
  'growthGraph',
  'growthGoals',
  'obstacles',
  'keyPeople',
  'aspiration',
  'vulnerabilityValidation',
  'mirrorBack',
  'featureSummary',
  'founderNote',
  'devotionalSegue',
  'readDevotional',
  'celebration',
  'commitment1',
  'commitment2',
  'threeStepPaywall',
  'purchaseConfirmation',
  'themeType',
  'studySubject',
  'currentSituation',
  'diagnosticRound',
  'spiritualSeeking',
  'upcomingEvent',
  'readingDuration',
  'devotionalLength',
  'reminderTime',
];

const ALL_IDS_WITH_FIRST_DAYS = FIRST_RUN_STEP_IDS.flatMap((id) => (id === 'celebration' ? [id, 'firstDays'] : [id]));
const FIRST_RUN_STEPS = FIRST_RUN_STEP_IDS.map((id) => ({ id }));

describe('onboarding step helpers', () => {
  const allSteps = [
    { id: 'hook' },
    { id: 'solution' },
    { id: 'unfoldIntro' },
    { id: 'name', skipIfHasValue: true },
    { id: 'aboutMe', skipIfHasValue: true },
    { id: 'stylePreferences1' },
    { id: 'lifeStage' },
    { id: 'stylePreferences2' },
    { id: 'contentDepth' },
    { id: 'relationshipWithGod' },
    { id: 'bibleFrequency' },
    { id: 'founderNote' },
    { id: 'featureSummary' },
    { id: 'threeStepPaywall' },
    { id: 'purchaseConfirmation' },
    { id: 'themeType' },
    { id: 'studySubject' },
    { id: 'currentSituation' },
  ];

  it('starts returning users at the first non-cinematic series-building step', () => {
    const existingUser = {
      hasCompletedOnboarding: true,
      name: 'Nick',
      aboutMe: 'Builder',
    };

    const filtered = getFilteredOnboardingSteps(allSteps, existingUser, {
      selectedMainOption: 'guided',
    });

    expect(filtered.map((step) => step.id)).toEqual([
      'relationshipWithGod',
      'bibleFrequency',
      'themeType',
      'currentSituation',
    ]);
    expect(getInitialOnboardingStepId(allSteps, existingUser)).toBe('relationshipWithGod');
  });

  it('can deep-start returning users at the new-series discovery selection screen', () => {
    const existingUser = {
      hasCompletedOnboarding: true,
      name: 'Nick',
      aboutMe: 'Builder',
    };

    expect(getInitialOnboardingStepId(allSteps, existingUser, undefined, 'themeType')).toBe('themeType');
  });

  it('ignores a requested start step when that step is filtered out', () => {
    const existingUser = {
      hasCompletedOnboarding: true,
      name: 'Nick',
      aboutMe: 'Builder',
    };

    expect(getInitialOnboardingStepId(allSteps, existingUser, undefined, 'threeStepPaywall')).toBe('relationshipWithGod');
  });

  it('keeps required profile fields for returning users when they are still missing', () => {
    const existingUser = {
      hasCompletedOnboarding: true,
      name: '',
      aboutMe: '',
    };

    const filtered = getFilteredOnboardingSteps(allSteps, existingUser, {
      selectedMainOption: 'guided',
    });

    expect(filtered.map((step) => step.id)).toEqual([
      'name',
      'aboutMe',
      'relationshipWithGod',
      'bibleFrequency',
      'themeType',
      'currentSituation',
    ]);
    expect(getInitialOnboardingStepId(allSteps, existingUser)).toBe('name');
  });

  it('drops the reading and its celebration once the reader goes on without a first reading', () => {
    const steps = ['devotionalSegue', 'readDevotional', 'celebration', 'commitment1'].map((id) => ({ id }));
    const ids = (wentOnWithoutFirstReading: boolean) =>
      getFilteredOnboardingSteps(steps, null, { wentOnWithoutFirstReading }).map((step) => step.id);
    expect(ids(true)).toEqual(['devotionalSegue', 'commitment1']);
    expect(ids(false)).toEqual(['devotionalSegue', 'readDevotional', 'celebration', 'commitment1']);
  });

  it('asks what the reader hopes for once: the new series question goes when the first run already heard it', () => {
    const steps = ['aspiration', 'currentSituation', 'spiritualSeeking', 'upcomingEvent'].map((id) => ({ id }));
    const ids = (hopeAlreadyGiven: boolean) => getFilteredOnboardingSteps(steps, { hasCompletedOnboarding: true }, { hopeAlreadyGiven }).map((step) => step.id);
    expect(ids(true)).toEqual(['aspiration', 'currentSituation', 'upcomingEvent']);
    expect(ids(false)).toContain('spiritualSeeking');
  });

  it('preserves the first-time cinematic flow for brand-new users', () => {
    const filtered = getFilteredOnboardingSteps(allSteps, null);

    const asked = allSteps.map((step) => step.id).filter((id) => !FIRST_RUN_SKIP_STEP_IDS.has(id));
    expect(filtered.map((step) => step.id)).toEqual(asked);
    expect(getInitialOnboardingStepId(allSteps, null)).toBe('hook');
  });

  it('skips study subject for theme and guided flows', () => {
    expect(
      getFilteredOnboardingSteps(allSteps, { hasCompletedOnboarding: true }, { selectedMainOption: 'theme' }).map((step) => step.id),
    ).not.toContain('studySubject');

    expect(
      getFilteredOnboardingSteps(allSteps, { hasCompletedOnboarding: true }, { selectedMainOption: 'guided' }).map((step) => step.id),
    ).not.toContain('studySubject');
  });

  it('skips study subject until a type needing it is selected', () => {
    expect(
      getFilteredOnboardingSteps(allSteps, { hasCompletedOnboarding: true }, { selectedMainOption: 'type' }).map((step) => step.id),
    ).not.toContain('studySubject');

    expect(
      getFilteredOnboardingSteps(allSteps, { hasCompletedOnboarding: true }, { selectedMainOption: 'type', selectedType: 'personal' }).map((step) => step.id),
    ).not.toContain('studySubject');

    expect(
      getFilteredOnboardingSteps(allSteps, { hasCompletedOnboarding: true }, { selectedMainOption: 'type', selectedType: 'book_study' }).map((step) => step.id),
    ).toContain('studySubject');
  });

  it('returns contextual chips for theme, type, and guided onboarding paths', () => {
    expect(
      getContextualSituationChips({
        selectedMainOption: 'theme',
        selectedThemes: ['rest'],
      }).slice(0, 3),
    ).toEqual(['Burned out', "Can't stop", 'Guilty resting']);

    expect(
      getContextualSituationChips({
        selectedMainOption: 'type',
        selectedType: 'book_study',
      }).slice(0, 3),
    ).toEqual(['Curious', 'Intimidated', 'Excited']);

    expect(
      getContextualSituationChips({ selectedMainOption: 'guided' }).slice(0, 3),
    ).toEqual(['A relationship', 'My future', 'Work stress']);
  });

  it('falls back to generic chips when a contextual selection has no match', () => {
    expect(
      getContextualSituationChips({
        selectedMainOption: 'theme',
        selectedThemes: ['unknown-theme'],
      }).slice(0, 3),
    ).toEqual(['A relationship', 'My future', 'Work stress']);

    expect(
      getContextualSituationChips({
        selectedMainOption: 'type',
        selectedType: 'unknown-type',
      }).slice(0, 3),
    ).toEqual(['A relationship', 'My future', 'Work stress']);
  });

  it('classifies onboarding chrome and full-screen step types', () => {
    expect(shouldShowOnboardingContinue({ canProceed: true, stepType: 'multiline' })).toBe(true);
    expect(shouldShowOnboardingContinue({ canProceed: false, stepType: 'multiline' })).toBe(false);
    expect(shouldShowOnboardingContinue({ canProceed: true, stepType: 'choice' })).toBe(false);
    expect(shouldShowOnboardingContinue({ canProceed: true, stepType: 'threeStepPaywall' })).toBe(false);

    // The bar holds its space before the step can proceed, so nothing moves when it appears.
    expect(canStepShowContinue('multiline')).toBe(true);
    expect(canStepShowContinue('choice')).toBe(false);
    // These open with an answer chosen, so it can be accepted without tapping it again.
    expect(canStepShowContinue('choice', 'readingDuration')).toBe(true);
    expect(canStepShowContinue('choice', 'devotionalLength')).toBe(true);
    expect(canStepShowContinue('timeChoice', 'reminderTime')).toBe(true);
    expect(canStepShowContinue('choice', 'bibleFrequency')).toBe(false);

    expect(isFullScreenOnboardingStepType('hook')).toBe(true);
    expect(isFullScreenOnboardingStepType('featureSummary')).toBe(true);
    expect(isFullScreenOnboardingStepType('threeStepPaywall')).toBe(true);
    expect(isFullScreenOnboardingStepType('multiline')).toBe(false);
    expect(isFullScreenOnboardingStepType(undefined)).toBe(false);
  });

  it('selects onboarding step layout modes', () => {
    expect(getOnboardingStepLayoutMode({ stepType: 'threeStepPaywall' })).toBe('fullScreen');
    expect(
      getOnboardingStepLayoutMode({
        baseStepType: 'themeType',
        themeSelectionMode: 'theme',
        stepType: 'themeType',
      }),
    ).toBe('selectionScroll');
    expect(getOnboardingStepLayoutMode({ baseStepType: 'studySubject', stepType: 'studySubject' })).toBe('selectionScroll');
    expect(getOnboardingStepLayoutMode({ stepType: 'multiline' })).toBe('standardScroll');
  });

  describe('onboarding sample generation', () => {
    const answers = {
      name: 'Nick',
      aboutMe: 'Building Unfold',
      currentSituation: 'I need peace in a launch week',
      aspiration: 'I want to trust God with the outcome',
      tone: 'poetic' as const,
      depth: 'theological' as const,
      faithBackground: 'mature' as const,
      lifeStage: 'building' as const,
      relationshipWithGod: 'ups-and-downs',
      growthGoals: ['pray more honestly'],
      obstacles: ['anxiety'],
    };
    const buildRequest = (overrides: Partial<typeof answers> = {}) =>
      buildOnboardingSampleGenerationRequest({
        answers: { ...answers, ...overrides },
        existingUser: { name: 'Nicholas', aboutMe: 'Fallback', bibleTranslation: 'ESV' },
      });

    it('lets the backend own onboarding sample devotional identity and uses onboarding job type', () => {
      const request = buildOnboardingSampleGenerationRequest({
        answers,
        existingUser: { name: 'Nicholas', aboutMe: 'Fallback', bibleTranslation: 'ESV' },
      });

      expect(request).toMatchObject({
        dayNumber: 1,
        jobType: 'onboarding',
      });
      expect(request).not.toHaveProperty('devotionalId');
      expect(request.jobType).not.toBe('initial_arc');
      expect(request.jobType).not.toBe('day');
      expect(request.userContext).toMatchObject({
        name: 'Nick',
        aboutMe: 'Building Unfold',
        situation: 'I need peace in a launch week',
        seeking: 'I want to trust God with the outcome',
        bibleTranslation: 'ESV',
        writingStyle: {
          tone: 'poetic',
          depth: 'theological',
          faithBackground: 'mature',
          lifeStage: 'building',
        },
      });
    });

    it('falls back to existing user writing style if returning flow skips style screens', () => {
      const request = buildOnboardingSampleGenerationRequest({
        answers: {
          name: 'Nick',
          aboutMe: 'Building Unfold',
          currentSituation: 'I need peace in a launch week',
          aspiration: 'I want to trust God with the outcome',
          relationshipWithGod: 'ups-and-downs',
          growthGoals: ['pray more honestly'],
          obstacles: ['anxiety'],
        },
        existingUser: {
          name: 'Nicholas',
          aboutMe: 'Fallback',
          bibleTranslation: 'BSB',
          writingStyle: {
            tone: 'direct',
            depth: 'simple',
            faithBackground: 'new',
            lifeStage: 'student',
          },
        },
      });

      expect(request.userContext.writingStyle).toEqual({
        tone: 'direct',
        depth: 'simple',
        faithBackground: 'new',
        lifeStage: 'student',
      });
    });

    it('submits on the first transition out of aspiration when no sample job exists', () => {
      expect(
        shouldStartOnboardingSampleGeneration({
          currentStepId: 'aspiration',
          existingJobId: null,
          existingDevotionalDay: null,
          submittedRequest: null,
          nextRequest: buildRequest(),
        }),
      ).toBe(true);
    });

    it('resubmits when a job was restored from storage with no known submitted request', () => {
      expect(
        shouldStartOnboardingSampleGeneration({
          currentStepId: 'aspiration',
          existingJobId: 'job-restored',
          existingDevotionalDay: null,
          submittedRequest: null,
          nextRequest: buildRequest(),
        }),
      ).toBe(true);
    });

    it('does not resubmit an identical rebuilt request when a sample job exists', () => {
      expect(
        shouldStartOnboardingSampleGeneration({
          currentStepId: 'aspiration',
          existingJobId: 'job-1',
          existingDevotionalDay: null,
          submittedRequest: buildRequest(),
          nextRequest: buildRequest(),
        }),
      ).toBe(false);
    });

    it('resubmits when relationshipWithGod changes', () => {
      expect(
        shouldStartOnboardingSampleGeneration({
          currentStepId: 'aspiration',
          existingJobId: 'job-1',
          existingDevotionalDay: null,
          submittedRequest: buildRequest(),
          nextRequest: buildRequest({ relationshipWithGod: 'close' }),
        }),
      ).toBe(true);
    });

    it('resubmits when growthGoals are added, removed, or reordered', () => {
      const submittedRequest = buildRequest({
        growthGoals: ['pray more honestly', 'study scripture'],
      });
      const changedGrowthGoals = [
        ['pray more honestly', 'study scripture', 'serve consistently'],
        ['pray more honestly'],
        ['study scripture', 'pray more honestly'],
      ];

      changedGrowthGoals.forEach((growthGoals) => {
        expect(
          shouldStartOnboardingSampleGeneration({
            currentStepId: 'aspiration',
            existingJobId: 'job-1',
            existingDevotionalDay: null,
            submittedRequest,
            nextRequest: buildRequest({ growthGoals }),
          }),
        ).toBe(true);
      });
    });

    it('resubmits when obstacles change', () => {
      expect(
        shouldStartOnboardingSampleGeneration({
          currentStepId: 'aspiration',
          existingJobId: 'job-1',
          existingDevotionalDay: null,
          submittedRequest: buildRequest(),
          nextRequest: buildRequest({ obstacles: ['busyness'] }),
        }),
      ).toBe(true);
    });

    it('resubmits when aspiration text changes', () => {
      expect(
        shouldStartOnboardingSampleGeneration({
          currentStepId: 'aspiration',
          existingJobId: 'job-1',
          existingDevotionalDay: null,
          submittedRequest: buildRequest(),
          nextRequest: buildRequest({ aspiration: 'I want to trust God in uncertainty' }),
        }),
      ).toBe(true);
    });

    it('does not resubmit changed answers after a devotional day exists', () => {
      expect(
        shouldStartOnboardingSampleGeneration({
          currentStepId: 'aspiration',
          existingJobId: 'job-1',
          existingDevotionalDay: { id: 'day-1' },
          submittedRequest: buildRequest(),
          nextRequest: buildRequest({ obstacles: ['busyness'] }),
        }),
      ).toBe(false);
    });

    it('does not submit changed answers from a non-aspiration step', () => {
      expect(
        shouldStartOnboardingSampleGeneration({
          currentStepId: 'growthGoals',
          existingJobId: 'job-1',
          existingDevotionalDay: null,
          submittedRequest: buildRequest(),
          nextRequest: buildRequest({ growthGoals: ['study scripture'] }),
        }),
      ).toBe(false);
    });
  });

  describe('shapeKeyPeople', () => {
    it('drops entries with an empty or missing name', () => {
      expect(
        shapeKeyPeople([
          { name: '', relationship: 'Spouse' },
          { name: '   ', relationship: 'Friend' },
          { relationship: 'Mentor' },
          { name: 'Sam', relationship: 'Parent' },
        ]),
      ).toEqual([{ name: 'Sam', relationship: 'Parent' }]);
    });

    it('caps the result at 5 people', () => {
      const people = Array.from({ length: 8 }, (_, i) => ({ name: `Person ${i}`, relationship: `Rel ${i}` }));
      expect(shapeKeyPeople(people)).toHaveLength(5);
    });

    it('trims names to the max length', () => {
      const longName = 'x'.repeat(80);
      expect(shapeKeyPeople([{ name: longName, relationship: 'Friend' }])[0].name).toHaveLength(50);
    });

    it('returns an empty array for null or undefined input', () => {
      expect(shapeKeyPeople(null)).toEqual([]);
      expect(shapeKeyPeople(undefined)).toEqual([]);
    });

    it('keeps multiple people with the same relationship in order', () => {
      expect(
        shapeKeyPeople([
          { name: 'Anthony', relationship: 'Friend' },
          { name: 'Mi Young', relationship: 'Friend' },
        ]),
      ).toEqual([
        { name: 'Anthony', relationship: 'Friend' },
        { name: 'Mi Young', relationship: 'Friend' },
      ]);
    });

    it('strips editing-only fields so the stored shape stays { name, relationship }', () => {
      const shaped = shapeKeyPeople([
        { id: 'kp-1', name: 'Anthony', relationship: 'Friend' },
        { id: 'kp-2', name: 'Sam', relationship: 'Spouse' },
      ] as KeyPersonRow[]);
      expect(shaped).toEqual([
        { name: 'Anthony', relationship: 'Friend' },
        { name: 'Sam', relationship: 'Spouse' },
      ]);
      for (const person of shaped) expect(Object.keys(person).sort()).toEqual(['name', 'relationship']);
    });
  });

  describe('key people editing rows', () => {
    it('adds a row per chip tap, so the same relationship can appear twice with distinct ids', () => {
      const once = addKeyPerson([], 'Friend');
      const twice = addKeyPerson(once, 'Friend');
      expect(twice).toHaveLength(2);
      expect(twice.map((p) => p.relationship)).toEqual(['Friend', 'Friend']);
      expect(twice.map((p) => p.name)).toEqual(['', '']);
      expect(twice[0].id).not.toBe(twice[1].id);
      expect(once).toHaveLength(1);
    });

    it('is a no-op that returns the same array once the cap is reached', () => {
      let people: KeyPersonRow[] = [];
      for (let i = 0; i < KEY_PEOPLE_MAX_COUNT; i += 1) people = addKeyPerson(people, 'Friend');
      expect(people).toHaveLength(5);
      expect(addKeyPerson(people, 'Mentor')).toBe(people);
    });

    it('removes only the row with the given id', () => {
      const people = addKeyPerson(addKeyPerson(addKeyPerson([], 'Friend'), 'Friend'), 'Spouse');
      const removed = removeKeyPerson(people, people[0].id);
      expect(removed.map((p) => p.id)).toEqual([people[1].id, people[2].id]);
      expect(removeKeyPerson(people, 'missing')).toEqual(people);
    });

    it('renames only the row with the given id and keeps the name within the limit', () => {
      const people = addKeyPerson(addKeyPerson([], 'Friend'), 'Friend');
      const renamed = renameKeyPerson(people, people[1].id, 'Mi Young');
      expect(renamed[0].name).toBe('');
      expect(renamed[1].name).toBe('Mi Young');
      expect(renamed[1].id).toBe(people[1].id);
      expect(renameKeyPerson(people, people[0].id, 'x'.repeat(80))[0].name).toHaveLength(50);
      expect(renameKeyPerson(people, people[0].id, 'x'.repeat(80), 10)[0].name).toHaveLength(10);
    });

    it('gives restored rows without ids a distinct id and keeps existing ids', () => {
      const rows = withKeyPersonIds([
        { name: 'Anthony', relationship: 'Friend' },
        { name: 'Mi Young', relationship: 'Friend' },
        { id: 'kp-kept', name: 'Sam', relationship: 'Spouse' },
      ]);
      expect(rows.map((p) => ({ name: p.name, relationship: p.relationship }))).toEqual([
        { name: 'Anthony', relationship: 'Friend' },
        { name: 'Mi Young', relationship: 'Friend' },
        { name: 'Sam', relationship: 'Spouse' },
      ]);
      expect(rows[0].id).toBeTruthy();
      expect(rows[0].id).not.toBe(rows[1].id);
      expect(rows[2].id).toBe('kp-kept');
      expect(withKeyPersonIds(null)).toEqual([]);
      expect(withKeyPersonIds(undefined)).toEqual([]);
    });

    it('numbers row labels only while a relationship repeats', () => {
      const people = addKeyPerson(addKeyPerson(addKeyPerson([], 'Friend'), 'Spouse'), 'Friend');
      expect(people.map((_, index) => keyPersonRowLabel(people, index))).toEqual(['Friend 1', 'Spouse', 'Friend 2']);
      const survivors = removeKeyPerson(people, people[0].id);
      expect(survivors.map((_, index) => keyPersonRowLabel(survivors, index))).toEqual(['Spouse', 'Friend']);
      expect(keyPersonRowLabel(people, people.length)).toBe('');
    });

    it('shows the count on a chip only once two rows share the relationship', () => {
      expect(keyPersonChipLabel('Friend', 0)).toBe('Friend');
      expect(keyPersonChipLabel('Friend', 1)).toBe('Friend');
      expect(keyPersonChipLabel('Friend', 2)).toBe('Friend \u00B7 2');
      expect(keyPersonChipLabel('Friend', 2)).toBe('Friend · 2');
    });

    it('mints ids from the clock and a random component, unique per row', () => {
      const people = addKeyPerson(addKeyPerson([], 'Friend'), 'Friend');
      for (const person of people) expect(person.id).toMatch(/^kp-[0-9a-z]+-[0-9a-z]+$/);
      expect(people[0].id).not.toBe(people[1].id);
    });

    it('keeps a row id stable through rename, removal of a sibling, and re-normalisation', () => {
      const people = addKeyPerson(addKeyPerson([], 'Friend'), 'Spouse');
      const [friend, spouse] = people;
      const renamed = renameKeyPerson(people, friend.id, 'Anthony');
      expect(renamed[0].id).toBe(friend.id);
      const survivors = removeKeyPerson(renamed, spouse.id);
      expect(survivors.map((p) => p.id)).toEqual([friend.id]);
      expect(withKeyPersonIds(survivors)[0].id).toBe(friend.id);
    });

    it('disables the chip with a hint only once the cap is reached', () => {
      expect(keyPersonChipAccessibility('Friend', 0, 0)).toEqual({
        label: 'Add Friend',
        hint: undefined,
        disabled: false,
      });
      expect(keyPersonChipAccessibility('Friend', 2, KEY_PEOPLE_MAX_COUNT - 1)).toEqual({
        label: 'Add another Friend, 2 added',
        hint: undefined,
        disabled: false,
      });
      expect(keyPersonChipAccessibility('Friend', 2, KEY_PEOPLE_MAX_COUNT)).toEqual({
        label: 'Add another Friend, 2 added',
        hint: 'Maximum of 5 people reached. Remove a person to add another.',
        disabled: true,
      });
      expect(keyPersonChipAccessibility('Mentor', 0, KEY_PEOPLE_MAX_COUNT)).toEqual({
        label: 'Add Mentor',
        hint: 'Maximum of 5 people reached. Remove a person to add another.',
        disabled: true,
      });
      expect(keyPersonChipAccessibility('Friend', 1, 2, 2).disabled).toBe(true);
    });

    it('prints the cap message only at the cap and reuses it as the chip hint', () => {
      expect(keyPeopleCapMessage(0)).toBeUndefined();
      expect(keyPeopleCapMessage(KEY_PEOPLE_MAX_COUNT - 1)).toBeUndefined();
      expect(keyPeopleCapMessage(KEY_PEOPLE_MAX_COUNT)).toBe(
        'Maximum of 5 people reached. Remove a person to add another.',
      );
      expect(keyPeopleCapMessage(2, 2)).toBe('Maximum of 2 people reached. Remove a person to add another.');
      expect(keyPersonChipAccessibility('Friend', 1, KEY_PEOPLE_MAX_COUNT).hint).toBe(
        keyPeopleCapMessage(KEY_PEOPLE_MAX_COUNT),
      );
    });
  });

  describe('shapeUpcomingEvent', () => {
    it('returns undefined unless both label and date are set', () => {
      expect(shapeUpcomingEvent(null)).toBeUndefined();
      expect(shapeUpcomingEvent({ label: '', date: '2026-08-15' })).toBeUndefined();
      expect(shapeUpcomingEvent({ label: 'A court date', date: '' })).toBeUndefined();
      expect(shapeUpcomingEvent({ label: '  ', date: '2026-08-15' })).toBeUndefined();
    });

    it('trims the label when both fields are present', () => {
      expect(shapeUpcomingEvent({ label: '  A move  ', date: '2026-08-15' })).toEqual({
        label: 'A move',
        date: '2026-08-15',
      });
    });
  });

  describe('resolveQuickDateChip', () => {
    // Wednesday, August 5, 2026
    const reference = new Date(2026, 7, 5);

    it('maps tomorrow to a single day ahead', () => {
      expect(resolveQuickDateChip('tomorrow', reference)).toBe('2026-08-06');
    });

    it('maps this-weekend to the upcoming Saturday', () => {
      expect(resolveQuickDateChip('this-weekend', reference)).toBe('2026-08-08');
    });

    it('maps next-week to 7 days ahead', () => {
      expect(resolveQuickDateChip('next-week', reference)).toBe('2026-08-12');
    });

    it('maps in-two-weeks to 14 days ahead', () => {
      expect(resolveQuickDateChip('in-two-weeks', reference)).toBe('2026-08-19');
    });

    it('maps in-a-month to the same day next month', () => {
      expect(resolveQuickDateChip('in-a-month', reference)).toBe('2026-09-05');
    });

    it('treats a Saturday reference as this weekend itself', () => {
      const saturday = new Date(2026, 7, 8);
      expect(resolveQuickDateChip('this-weekend', saturday)).toBe('2026-08-08');
    });

    it('rolls in-a-month over a year boundary', () => {
      const december = new Date(2026, 11, 20);
      expect(resolveQuickDateChip('in-a-month', december)).toBe('2027-01-20');
    });
  });

  describe('formatDateOnly / formatDateOnlyForDisplay', () => {
    it('formats a Date as a local yyyy-mm-dd string', () => {
      expect(formatDateOnly(new Date(2026, 0, 5))).toBe('2026-01-05');
    });

    it('formats a yyyy-mm-dd string for display', () => {
      expect(formatDateOnlyForDisplay('2026-08-15')).toBe('Aug 15');
    });

    it('returns the input unchanged when malformed', () => {
      expect(formatDateOnlyForDisplay('not-a-date')).toBe('not-a-date');
    });
  });

  describe('G1 what a first run is not asked', () => {
    it('drops the questions about a series and the pages that need no answer, and reminderTime is last', () => {
      const filtered = getFilteredOnboardingSteps(FIRST_RUN_STEPS, null);
      const ids = filtered.map((step) => step.id);
      expect([...FIRST_RUN_SKIP_STEP_IDS]).toEqual([
        'themeType',
        'studySubject',
        'currentSituation',
        'diagnosticRound',
        'spiritualSeeking',
        'upcomingEvent',
        'readingDuration',
        'devotionalLength',
        'stylePreferences2',
        'contentDepth',
        'relationshipWithGod',
        'bibleFrequency',
        'shockStat',
        'growthGraph',
        'growthGoals',
        'keyPeople',
        'vulnerabilityValidation',
        'founderNote',
      ]);
      for (const skipId of FIRST_RUN_SKIP_STEP_IDS) {
        expect(ids).not.toContain(skipId);
      }
      expect(ids.at(-1)).toBe('reminderTime');
    });

    it('still asks a reader who starts another series', () => {
      const existingUser = {
        hasCompletedOnboarding: true,
        name: 'Nick',
        aboutMe: 'Builder',
      };

      const filtered = getFilteredOnboardingSteps(allSteps, existingUser, {
        selectedMainOption: 'guided',
      });

      expect(filtered.map((step) => step.id)).toEqual([
        'relationshipWithGod',
        'bibleFrequency',
        'themeType',
        'currentSituation',
      ]);
    });
  });

  describe('G3 back target', () => {
    it('stops a new series at its entry step and preserves Back within discovery', () => {
      const context = {
        stepIds: ['commitment1', 'themeType', 'currentSituation'],
        purchasedDuringOnboarding: false,
        entryStepId: 'themeType',
      };
      expect(resolveOnboardingBackTarget({ ...context, currentStepId: 'themeType' })).toBeNull();
      expect(resolveOnboardingBackTarget({ ...context, currentStepId: 'commitment1' })).toBeNull();
      expect(resolveOnboardingBackTarget({ ...context, currentStepId: 'currentSituation' })).toBe('themeType');
    });
    it('returns null when purchased and the previous id is purchaseConfirmation or threeStepPaywall', () => {
      expect(resolveOnboardingBackTarget({
        stepIds: ['threeStepPaywall', 'purchaseConfirmation', 'reminderTime'],
        currentStepId: 'reminderTime',
        purchasedDuringOnboarding: true,
      })).toBeNull();

      expect(resolveOnboardingBackTarget({
        stepIds: ['commitment1', 'threeStepPaywall', 'purchaseConfirmation'],
        currentStepId: 'purchaseConfirmation',
        purchasedDuringOnboarding: true,
      })).toBeNull();
    });

    it('returns the previous id when not purchased', () => {
      expect(resolveOnboardingBackTarget({
        stepIds: ['threeStepPaywall', 'purchaseConfirmation', 'themeType'],
        currentStepId: 'themeType',
        purchasedDuringOnboarding: false,
      })).toBe('purchaseConfirmation');
    });
  });

  describe('G2 resume floor', () => {
    const autoList = getFilteredOnboardingSteps(
      FIRST_RUN_STEPS,
      null,
    ).map((step) => step.id);
    const setupList = FIRST_RUN_STEP_IDS;

    it('resumes purchaseConfirmation + purchased to reminderTime on the auto list and themeType on setup', () => {
      expect(resolveOnboardingResumeStep({
        savedStepId: 'purchaseConfirmation',
        allStepIds: FIRST_RUN_STEP_IDS,
        filteredStepIds: autoList,
        purchasedDuringOnboarding: true,
      })).toBe('reminderTime');

      expect(resolveOnboardingResumeStep({
        savedStepId: 'purchaseConfirmation',
        allStepIds: FIRST_RUN_STEP_IDS,
        filteredStepIds: setupList,
        purchasedDuringOnboarding: true,
      })).toBe('themeType');
    });

    it('keeps a saved reminderTime on the auto list', () => {
      expect(resolveOnboardingResumeStep({
        savedStepId: 'reminderTime',
        allStepIds: FIRST_RUN_STEP_IDS,
        filteredStepIds: autoList,
        purchasedDuringOnboarding: true,
      })).toBe('reminderTime');
    });

    it('never resumes a purchased walk-through onto commitment1 or threeStepPaywall', () => {
      for (const savedStepId of ['commitment1', 'threeStepPaywall'] as const) {
        expect(resolveOnboardingResumeStep({
          savedStepId,
          allStepIds: FIRST_RUN_STEP_IDS,
          filteredStepIds: autoList,
          purchasedDuringOnboarding: true,
        })).not.toBe('commitment1');
        expect(resolveOnboardingResumeStep({
          savedStepId,
          allStepIds: FIRST_RUN_STEP_IDS,
          filteredStepIds: autoList,
          purchasedDuringOnboarding: true,
        })).not.toBe('threeStepPaywall');
        expect(resolveOnboardingResumeStep({
          savedStepId,
          allStepIds: FIRST_RUN_STEP_IDS,
          filteredStepIds: setupList,
          purchasedDuringOnboarding: true,
        })).not.toBe('commitment1');
        expect(resolveOnboardingResumeStep({
          savedStepId,
          allStepIds: FIRST_RUN_STEP_IDS,
          filteredStepIds: setupList,
          purchasedDuringOnboarding: true,
        })).not.toBe('threeStepPaywall');
      }
    });

    it('gives themeType after a purchased intent past expiresAt is abandoned at mount', () => {
      // Mount abandon lives in onboarding.tsx (not this lane). After abandon,
      // autoTrialMode is false, so resume uses the setup list.
      expect(resolveOnboardingResumeStep({
        savedStepId: 'purchaseConfirmation',
        allStepIds: FIRST_RUN_STEP_IDS,
        filteredStepIds: setupList,
        purchasedDuringOnboarding: true,
      })).toBe('themeType');
    });
  });

  describe('three free days', () => {
    const allIds = ALL_IDS_WITH_FIRST_DAYS;
    const all = allIds.map((id) => ({ id }));
    const idsOf = (firstDaysActive: boolean) => (
      getFilteredOnboardingSteps(all, null, { firstDaysActive }).map((step) => step.id)
    );
    const resume = (savedStepId: string, firstDaysActive: boolean, purchasedDuringOnboarding = false) => (
      resolveOnboardingResumeStep({
        savedStepId,
        allStepIds: allIds,
        filteredStepIds: idsOf(firstDaysActive),
        hasSampleDevotionalDay: true,
        purchasedDuringOnboarding,
      })
    );

    it('asks one thing between the first reading and the offer', () => {
      const ids = idsOf(true);
      expect(ids.slice(ids.indexOf('readDevotional'))).toEqual([
        'readDevotional', 'firstDays', 'reminderTime', 'threeStepPaywall', 'purchaseConfirmation',
      ]);
    });

    it('leaves setup as it was without them', () => {
      const ids = idsOf(false);
      expect(ids.slice(ids.indexOf('readDevotional'))).toEqual([
        'readDevotional', 'celebration', 'commitment1', 'commitment2', 'threeStepPaywall', 'purchaseConfirmation', 'reminderTime',
      ]);
    });

    it('comes back to the page it was closed on, and never into the reading again', () => {
      expect(resume('readDevotional', true)).toBe('readDevotional');
      expect(resume('firstDays', true)).toBe('firstDays');
      expect(resume('reminderTime', true)).toBe('reminderTime');
      expect(resume('threeStepPaywall', true)).toBe('threeStepPaywall');
      // The server's answer came after setup had gone on without it.
      expect(resume('celebration', true)).toBe('firstDays');
      expect(resume('commitment1', true)).toBe('firstDays');
      // The days were refused while the app was closed.
      expect(resume('firstDays', false)).toBe('commitment1');
    });

    it('takes a reader who paid to the last page, and never back to the offer', () => {
      expect(resume('purchaseConfirmation', true, true)).toBe('purchaseConfirmation');
      expect(resume('reminderTime', true, true)).toBe('purchaseConfirmation');
    });
  });
});
