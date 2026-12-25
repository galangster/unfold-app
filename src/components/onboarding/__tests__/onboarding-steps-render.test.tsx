/**
 * Step-level render checks for findings from the 1.1.18 release smoke. The
 * harness mirrors src/lib/__tests__/onboarding-completion-render.test.tsx and
 * opens the screen at one step through ?startAt=.
 */
import React from 'react';
import { ScrollView, TextInput } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { pressableAncestor } from '@/lib/__tests__/fixtures/pressable-ancestor';

const renderer = jest.requireActual('react-test-renderer');
const { act } = renderer;

const mockReplace = jest.fn();
const mockFeatureSummaryCarousel = jest.fn((_props: unknown) => null);
const mockMmkvStore = new Map<string, string>();
let mockOnboardingSearchParams: Record<string, string> = { startAt: 'hook' };
let mockChapteredSeriesEnabled = false;
let mockConfigSettled = true;
const mockConfigListeners = new Set<() => void>();

jest.mock('@/components/onboarding/ReturningReaderSheet', () => ({ ReturningReaderSheet: () => null }));
jest.mock('react-native-reanimated', () => {
  const { View, Text: RNText } = jest.requireActual('react-native');
  const chainable = () => {
    const anim: Record<string, unknown> = {};
    for (const method of ['duration', 'delay', 'easing', 'springify', 'damping', 'build']) {
      anim[method] = () => anim;
    }
    return anim;
  };
  return {
    __esModule: true,
    default: { View, Text: RNText, createAnimatedComponent: (c: unknown) => c },
    FadeIn: chainable(),
    FadeOut: chainable(),
    Easing: { bezier: () => (value: number) => value, out: () => 0, in: () => 0, inOut: () => 0, linear: 0, cubic: 0, quad: 0 },
    useReducedMotion: () => true,
    useSharedValue: (initial: unknown) => ({ value: initial }),
    useAnimatedStyle: () => ({}),
    withTiming: (v: unknown) => v,
    withRepeat: (v: unknown) => v,
    withSequence: (v: unknown) => v,
    withDelay: (_d: unknown, v: unknown) => v,
  };
});
jest.mock('react-native-gesture-handler', () => {
  const { View, TouchableOpacity } = jest.requireActual('react-native');
  return { Gesture: { Pan: () => ({}), Tap: () => ({}) }, GestureDetector: ({ children }: { children: unknown }) => children, TouchableOpacity, View };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }) };
});
jest.mock('react-native-keyboard-controller', () => {
  const { ScrollView } = jest.requireActual('react-native');
  return { KeyboardAwareScrollView: ScrollView, KeyboardStickyView: ScrollView };
});
jest.mock('@react-native-community/datetimepicker', () => ({ __esModule: true, default: 'DateTimePicker' }));
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({
    canGoBack: () => true,
    replace: (...args: unknown[]) => mockReplace(...args),
    dismissTo: jest.fn(),
    back: jest.fn(),
    push: jest.fn(),
  }),
  useSegments: () => [],
  useNavigation: () => ({ getState: () => ({ index: 1, routes: [] }) }),
  useLocalSearchParams: () => mockOnboardingSearchParams,
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));
jest.mock('expo-image', () => ({ Image: 'ExpoImage' }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
}));
jest.mock('@/lib/notifications', () => ({ requestNotificationPermissions: jest.fn(async () => true) }));
jest.mock('@/lib/push-notifications', () => ({ registerPushToken: jest.fn(async () => 'registered') }));
jest.mock('@/lib/trial-notification', () => ({ syncTrialEndingNotification: jest.fn() }));
jest.mock('@/lib/auto-trial-telemetry', () => ({ trackNotificationPermissionAnswered: jest.fn() }));
jest.mock('@/lib/ui-state', () => ({
  useUIState: Object.assign(
    (selector: (s: Record<string, unknown>) => unknown) => selector({}),
    {
      getState: () => ({
        bumpNotificationPermissionEpoch: jest.fn(),
        setLaterEntryNotifyAskPending: jest.fn(),
      }),
    },
  ),
}));
jest.mock('@/lib/theme', () => ({
  AlwaysDarkTheme: ({ children }: { children: React.ReactNode }) => children,
  useTheme: () => ({ colors: { accent: '#C8A55C', text: '#F6EFE3', textMuted: '#B8AA96', background: '#111' }, isDark: true }),
}));
jest.mock('@/hooks/useOnboardingDarkColors', () => ({
  useOnboardingDarkColors: () => ({
    accent: '#C8A55C',
    background: '#111111',
    text: '#F6EFE3',
    textMuted: '#B8AA96',
    textSubtle: '#8D806D',
    textHint: '#6B5F4E',
    border: '#3A3328',
  }),
}));
const mockStoreState = {
  user: null as Record<string, unknown> | null,
  updateUser: jest.fn(),
  lifeContextDraft: null as string | null,
  setLifeContextDraft: jest.fn(),
  newSeriesLifeDraft: null as string | null,
  setNewSeriesLifeDraft: jest.fn(),
  setUser: jest.fn(),
  companionName: null as string | null,
  setCompanionName: jest.fn(),
  addDevotional: jest.fn(),
  devotionals: [],
};
jest.mock('@/lib/store', () => ({
  useUnfoldStore: Object.assign(
    (selector: (s: typeof mockStoreState) => unknown) => selector(mockStoreState),
    { getState: () => mockStoreState },
  ),
  flushUnfoldStorePersistAsync: jest.fn(async () => undefined),
  ACCENT_THEMES: [{ id: 'gold', dark: '#C8A55C' }],
}));
jest.mock('@/lib/revenuecatClient', () => ({
  getOfferings: jest.fn(),
  purchasePackage: jest.fn(),
  isRevenueCatEnabled: () => false,
  isTrialEligibleForProduct: jest.fn(),
}));
jest.mock('@/lib/mmkv-storage', () => ({
  mmkvStorage: {
    getItem: (key: string) => mockMmkvStore.get(key) ?? null,
    setItem: (key: string, value: string) => { mockMmkvStore.set(key, value); },
    removeItem: (key: string) => { mockMmkvStore.delete(key); },
  },
  getDeviceId: () => 'device-1',
}));
jest.mock('@/lib/remote-config', () => ({
  refreshRemoteConfig: jest.fn(async () => undefined),
  awaitRemoteConfigSettled: jest.fn(async () => ({ status: 'ok' })),
  readAutoTrialSwitchSnapshot: () => ({ enabled: true, maxTrialDays: 7, fetchedAtMs: 1, reason: 'ok' }),
  readChapteredSeriesEnabled: () => mockChapteredSeriesEnabled,
  hasRemoteConfigSettled: () => mockConfigSettled,
  subscribeRemoteConfig: (listener: () => void) => {
    mockConfigListeners.add(listener);
    return () => mockConfigListeners.delete(listener);
  },
}));
jest.mock('@/lib/device-timezone', () => ({ getDeviceTimezone: () => 'America/Chicago' }));
jest.mock('@/lib/logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('@/lib/review-prompt', () => ({ requestReviewOncePerVersion: jest.fn() }));
jest.mock('@/lib/voice-feature', () => ({ isVoiceCheckInsEnabled: () => false }));
jest.mock('@/lib/sentry', () => ({ addAppBreadcrumb: jest.fn(), captureAppEvent: jest.fn() }));
jest.mock('@/lib/devotional-service', () => ({
  generateAdaptiveQuestion: jest.fn(),
  generateDiagnosticQuestions: jest.fn(),
  generateMirrorBackText: jest.fn(),
}));
jest.mock('@/lib/generation-api', () => ({ submitGenerationJob: jest.fn() }));
jest.mock('@/lib/first-days', () => ({ beginFirstDays: jest.fn(), runFirstDays: jest.fn() }));
jest.mock('@/lib/generation-session', () => ({
  captureSyncSession: jest.fn(),
  isSyncSessionCurrent: () => true,
  SyncSessionInvalidatedError: class SyncSessionInvalidatedError extends Error {},
}));
jest.mock('@/components/TypewriterText', () => {
  const ReactActual = jest.requireActual('react');
  const { Text } = jest.requireActual('react-native');
  return {
    TypewriterText: ({ text, onComplete }: { text: string; onComplete?: () => void }) => {
      ReactActual.useEffect(() => {
        onComplete?.();
      }, [onComplete]);
      return ReactActual.createElement(Text, null, text);
    },
  };
});
jest.mock('@/components/onboarding/ThreeStepPaywall', () => ({ ThreeStepPaywall: () => null }));
jest.mock('@/components/EmberSystem', () => ({ EmberSystem: () => null }));
jest.mock('@/components/companion/CompanionAvatar', () => ({ CompanionAvatar: () => null }));
jest.mock('@/components/CompanionOrb', () => ({ CompanionOrb: () => null }));
jest.mock('@/components/VoiceInputBar', () => ({ VoiceInputBar: () => null }));
jest.mock('@/components/Current', () => ({ Current: () => null }));
jest.mock('@/components/ScatterTitle', () => ({ ScatterTitle: () => null }));
jest.mock('@/components/PremiumFeatureSheet', () => ({ PremiumFeatureSheet: () => null }));
jest.mock('@/components/icons', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/components/ui', () => ({ alpha: (c: string) => c }));
jest.mock('@/components/onboarding/OnboardingVoiceAnswerSheet', () => ({ OnboardingVoiceAnswerSheet: () => null }));
jest.mock('@/components/onboarding/VoiceAnswerButton', () => ({ VoiceAnswerButton: () => null }));
jest.mock('@/components/onboarding/ShockStat', () => ({ ShockStat: () => null }));
jest.mock('@/components/onboarding/GrowthGraph', () => ({ GrowthGraph: () => null }));
jest.mock('@/components/onboarding/MultiSelectPills', () => ({ MultiSelectPills: () => null }));
jest.mock('@/components/onboarding/VulnerabilityValidation', () => ({ VulnerabilityValidation: () => null }));
jest.mock('@/components/onboarding/FeatureSummaryCarousel', () => ({
  FeatureSummaryCarousel: (props: unknown) => mockFeatureSummaryCarousel(props),
}));
jest.mock('@/components/onboarding/DevotionalSegue', () => ({ DevotionalSegue: () => null }));
jest.mock('@/components/onboarding/ReadDevotionalStep', () => ({ ReadDevotionalStep: () => null }));
jest.mock('@/components/onboarding/OnboardingCelebration', () => ({ OnboardingCelebration: () => null }));
jest.mock('@/components/onboarding/CommitmentStep', () => ({ CommitmentStep: () => null }));
jest.mock('@/components/onboarding/WelcomeBackStep', () => ({ WelcomeBackStep: () => null }));

// eslint-disable-next-line import/first -- the screen import must run after Jest module mocks are registered.
import OnboardingScreen from '@/app/onboarding';
import { FIRST_RUN_SKIP_STEP_IDS } from '@/lib/onboarding-step-helpers';

type Tree = { root: { findAll: Function }; unmount: () => void };

let client: QueryClient;
let tree: Tree | null = null;

async function openAt(startAt: string, params: Record<string, string> = {}): Promise<Tree> {
  mockOnboardingSearchParams = { startAt, ...params };
  // The questions about a series are for a reader who starts another one.
  if (FIRST_RUN_SKIP_STEP_IDS.has(startAt)) mockStoreState.user ??= { name: 'Sam', hasCompletedOnboarding: true };
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  await act(async () => {
    tree = renderer.create(
      <QueryClientProvider client={client}>
        <OnboardingScreen />
      </QueryClientProvider>,
    );
    await Promise.resolve();
  });
  return tree!;
}

function textNodes(root: Tree, text: string) {
  return root.root.findAll((n: { props?: { children?: unknown } }) => n.props?.children === text);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockMmkvStore.clear();
  mockStoreState.user = null;
  mockStoreState.companionName = null;
});

afterEach(async () => {
  if (tree) {
    const mounted = tree;
    tree = null;
    await act(async () => {
      mounted.unmount();
      client.clear();
    });
  }
});

// 1.1.18 release smoke (F04): VoiceOver spelled the hook out letter by letter
// and found no button on the founder note.
describe('onboarding headline and button semantics', () => {
  it('reads the hook heading as one sentence', async () => {
    const screen = await openAt('hook');

    const labelled = screen.root.findAll(
      (n: { props?: { accessible?: boolean; accessibilityLabel?: string } }) =>
        n.props?.accessible === true
        && n.props?.accessibilityLabel === 'Ever open your Bible and not know where to start?',
      { deep: false },
    );
    expect(labelled).toHaveLength(1);
  });

  it('marks the founder note Continue as a button', async () => {
    const screen = await openAt('founderNote');

    const control = pressableAncestor(textNodes(screen, 'Continue')[0]) as { props: { accessibilityRole?: string } };
    expect(control.props.accessibilityRole).toBe('button');
  });
});

// 1.1.18 release smoke (F06): the confirm buttons started at y=876 on an
// 874-point screen, under generated text of varying length.
describe('mirror-back actions', () => {
  const reflection = 'You keep coming back to the quiet, and it keeps meeting you. '.repeat(12);
  const mockGenerateMirrorBackText = jest.requireMock('@/lib/devotional-service').generateMirrorBackText as jest.Mock;

  async function openMirrorBack(): Promise<Tree> {
    mockGenerateMirrorBackText.mockResolvedValue({
      content: {
        reflection,
        verse: 'Be still, and know that I am God.',
        verseRef: 'Psalm 46:10',
        anticipation: 'Something is being written for you right now.',
        workingRead: 'You want rest more than answers.',
      },
    });
    const screen = await openAt('mirrorBack');
    await act(async () => {
      await Promise.resolve();
    });
    return screen;
  }

  function insideScroll(screen: Tree, text: string): boolean {
    return screen.root
      .findAll((n: { type?: unknown }) => n.type === ScrollView)
      .some((scroll: Tree['root']) => scroll.findAll((n: { props?: { children?: unknown } }) => n.props?.children === text).length > 0);
  }

  it('keeps the confirm actions on screen while the reflection scrolls', async () => {
    const screen = await openMirrorBack();

    expect(insideScroll(screen, reflection)).toBe(true);
    expect(textNodes(screen, 'Yes, this feels right').length).toBeGreaterThan(0);
    expect(insideScroll(screen, 'Yes, this feels right')).toBe(false);
    expect(insideScroll(screen, 'Let me adjust something')).toBe(false);
  });

  it('gives its read before the verse, and does not say writing has begun before it asks', async () => {
    const screen = await openMirrorBack();
    const drawn = JSON.stringify((screen as unknown as { toJSON: () => unknown }).toJSON());

    expect(drawn).not.toContain('being written');
    expect(drawn.indexOf('You want rest more than answers.')).toBeGreaterThan(-1);
    expect(drawn.indexOf('You want rest more than answers.')).toBeLessThan(drawn.indexOf('Psalm 46:10'));
  });

  it('pins the actions to the bottom and pads the scroll by their measured height', async () => {
    const screen = await openMirrorBack();
    const footer = screen.root.findAll(
      (n: { props?: { testID?: string; onLayout?: unknown } }) =>
        n.props?.testID === 'mirror-back-actions' && typeof n.props?.onLayout === 'function',
    )[0];
    expect(footer.props.style).toMatchObject({ position: 'absolute', left: 0, right: 0, bottom: 0 });

    await act(async () => {
      footer.props.onLayout({ nativeEvent: { layout: { height: 180.4 } } });
    });

    // The scroll already ends with 120 pt of padding, so the spacer adds the
    // rest of the measured 181 pt footer.
    const spacers = screen.root
      .findAll((n: { type?: unknown }) => n.type === ScrollView)
      .flatMap((scroll: Tree['root']) => scroll.findAll((n: { props?: { testID?: string } }) => n.props?.testID === 'mirror-back-scroll-spacer'));
    expect(spacers.length).toBeGreaterThan(0);
    expect(spacers[0].props.style).toMatchObject({ height: 61 });
  });

  it('asks its question beside the two answers, not at the end of the text', async () => {
    const screen = await openMirrorBack();
    const footer = screen.root.findAll((n: { props?: { testID?: string } }) => n.props?.testID === 'mirror-back-actions')[0];

    expect(JSON.stringify(footer.findAll((n: { type?: unknown }) => n.type === 'Text').map((n: { props?: { children?: unknown } }) => n.props?.children))).toContain('Does this feel like where you are');
  });

  it('confirms the reflection and moves on to the feature summary', async () => {
    const screen = await openMirrorBack();

    await act(async () => {
      await pressableAncestor(textNodes(screen, 'Yes, this feels right')[0]).props.onPress();
    });

    expect(mockFeatureSummaryCarousel).toHaveBeenCalled();
  });

  it('opens the correction field in the scroll and drops the pinned actions', async () => {
    const screen = await openMirrorBack();

    await act(async () => {
      await pressableAncestor(textNodes(screen, 'Let me adjust something')[0]).props.onPress();
    });

    expect(textNodes(screen, 'Yes, this feels right')).toHaveLength(0);
    const field = screen.root.findAll((n: { type?: unknown }) => n.type === TextInput);
    expect(field).toHaveLength(1);
    expect(field[0].props.placeholder).toBe('What did we get wrong?');
  });
});

describe('optional questions about the reader’s life', () => {
  it.each(['growthGoals', 'obstacles'])('lets a reader pass %s when no choice fits', async (stepId) => {
    const screen = await openAt(stepId);

    expect(textNodes(screen, 'Skip for now').length).toBeGreaterThan(0);
  });

  it('offers Skip for now until something is written', async () => {
    const screen = await openAt('currentSituation');

    expect(textNodes(screen, 'Skip for now').length).toBeGreaterThan(0);
    expect(textNodes(screen, 'Continue')).toHaveLength(0);
  });

  describe('a new series that begins from a feeling', () => {
    const lifeAnswers = (root: Tree) => root.root
      .findAll((n: { props?: { value?: unknown; onChangeText?: unknown } }) => typeof n.props?.onChangeText === 'function')
      .map((n: { props: { value?: unknown } }) => n.props.value);

    beforeEach(() => { mockStoreState.user = { name: 'Sam', hasCompletedOnboarding: true }; });
    afterEach(() => { mockStoreState.newSeriesLifeDraft = null; });

    it('opens the life question on the word the reader picked', async () => {
      const screen = await openAt('currentSituation', { flow: 'newSeries', feeling: 'weary' });
      expect(lifeAnswers(screen)).toContain('I’m feeling weary.');
      // Not the reader's own writing yet, so it is not kept for another series.
      expect(mockStoreState.setNewSeriesLifeDraft).not.toHaveBeenCalled();
    });

    it('keeps what the reader had already written', async () => {
      mockStoreState.newSeriesLifeDraft = 'My mother is ill.';
      const screen = await openAt('currentSituation', { flow: 'newSeries', feeling: 'weary' });
      expect(lifeAnswers(screen)).toContain('My mother is ill.');
    });

    it('stays blank for a word it does not know', async () => {
      const screen = await openAt('currentSituation', { flow: 'newSeries', feeling: 'overjoyed' });
      expect(textNodes(screen, 'Skip for now').length).toBeGreaterThan(0);
      expect(textNodes(screen, 'Continue')).toHaveLength(0);
    });
  });

  it('says what is missing when an event has only a name or only a date', async () => {
    const screen = await openAt('upcomingEvent');
    const needsDate = 'Add a date too, so we can keep it in mind. An estimate is fine.';
    const needsName = 'Name it too, so we know what to walk toward.';
    const field = () => screen.root.findAll((n: { type?: unknown }) => n.type === TextInput)[0];
    expect(textNodes(screen, needsDate)).toHaveLength(0);
    expect(textNodes(screen, needsName)).toHaveLength(0);
    // The date is asked once there is something to date.
    expect(textNodes(screen, 'When is it?')).toHaveLength(0);

    await act(async () => field().props.onChangeText('Moving house'));
    expect(textNodes(screen, 'When is it?').length).toBeGreaterThan(0);
    expect(textNodes(screen, needsDate).length).toBeGreaterThan(0);

    await act(async () => pressableAncestor(textNodes(screen, 'Next week')[0]).props.onPress());
    expect(textNodes(screen, needsDate)).toHaveLength(0);

    await act(async () => field().props.onChangeText(''));
    expect(textNodes(screen, needsName).length).toBeGreaterThan(0);
  });

  it('keeps the date wheel open while it turns', async () => {
    const screen = await openAt('upcomingEvent');
    const wheel = () => screen.root.findAll((n: { type?: unknown }) => n.type === ('DateTimePicker' as unknown));

    const field = screen.root.findAll((n: { type?: unknown }) => n.type === TextInput)[0];
    await act(async () => field.props.onChangeText('Moving house'));
    await act(async () => pressableAncestor(textNodes(screen, 'Pick another date')[0]).props.onPress());
    await act(async () => wheel()[0].props.onChange({}, new Date(2030, 4, 1)));

    expect(wheel()).toHaveLength(1);
  });
});

// 1.1.18 release smoke (F10): onboarding stopped asking for the companion
// name on 2026-09-13 and saved the default 'Grace' for every reader. Nick:
// "the companion should be named what the user named it in the beginning".
describe('companion name', () => {
  type CarouselProps = {
    companionName: string;
    onCompanionNameChange: (name: string) => void;
    onComplete: () => void;
  };
  const carouselProps = () => mockFeatureSummaryCarousel.mock.calls.at(-1)?.[0] as unknown as CarouselProps;

  function findByLabel(root: Tree, label: string) {
    return root.root.findAll(
      (n: { props?: { accessibilityLabel?: string; onPress?: unknown } }) =>
        n.props?.accessibilityLabel === label && typeof n.props?.onPress === 'function',
    );
  }

  async function completeFromReminderTime() {
    const screen = await openAt('reminderTime');
    await act(async () => {
      findByLabel(screen, 'Create my series')[0].props.onPress();
    });
    await act(async () => {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 400);
      });
    });
    expect(mockStoreState.setUser).toHaveBeenCalledTimes(1);
    return mockStoreState.setUser.mock.calls[0][0] as { companionName?: string };
  }

  it('keeps the name the reader types on the feature summary', async () => {
    await openAt('featureSummary');

    await act(async () => {
      carouselProps().onCompanionNameChange('  Selah ');
    });
    await act(async () => {
      carouselProps().onComplete();
    });

    expect(mockStoreState.setCompanionName).toHaveBeenLastCalledWith('Selah');
  });

  it('keeps no name, not the default, when the reader leaves the field empty', async () => {
    await openAt('featureSummary');

    await act(async () => {
      carouselProps().onComplete();
    });

    expect(mockStoreState.setCompanionName).toHaveBeenLastCalledWith(null);
    expect(mockStoreState.setCompanionName).not.toHaveBeenCalledWith('Grace');
  });

  it('saves the typed name with the profile when onboarding completes', async () => {
    mockStoreState.companionName = 'Selah';

    const profile = await completeFromReminderTime();

    expect(profile.companionName).toBe('Selah');
    expect(mockStoreState.setCompanionName).toHaveBeenLastCalledWith('Selah');
  });

  it('keeps a typed name through a relaunch, which never returns to the feature summary', async () => {
    const screen = await openAt('featureSummary');
    await act(async () => {
      carouselProps().onCompanionNameChange('Selah');
    });
    // Let the draft autosave land, then close the app before the carousel ends.
    await act(async () => {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 400);
      });
    });
    await act(async () => {
      screen.unmount();
      client.clear();
    });
    tree = null;
    expect(mockStoreState.setCompanionName).not.toHaveBeenCalled();

    const profile = await completeFromReminderTime();

    expect(profile.companionName).toBe('Selah');
    expect(mockStoreState.setCompanionName).toHaveBeenLastCalledWith('Selah');
  });

  it('saves no name with the profile when the reader gave none', async () => {
    const profile = await completeFromReminderTime();

    expect(profile.companionName).toBeUndefined();
    expect(mockStoreState.setCompanionName).toHaveBeenLastCalledWith(null);
  });
});

// Weekly chapters, APP-5: the length card follows the chapteredSeries switch.
describe('onboarding series length cards', () => {
  afterEach(() => {
    mockChapteredSeriesEnabled = false;
    mockConfigSettled = true;
  });

  // A tap starts the step's 300 ms auto-advance. Let it run before teardown,
  // or its Keyboard.dismiss fires inside the next suite on this worker.
  async function settleAutoAdvance() {
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 400)); });
  }

  type Radio = { props: { accessibilityLabel: string; accessibilityState: { checked: boolean }; onPress: () => void } };
  function radios(root: Tree): Radio[] {
    const found = root.root.findAll((n: { props?: { accessibilityRole?: string; onPress?: unknown } }) =>
      n.props?.accessibilityRole === 'radio' && typeof n.props?.onPress === 'function') as Radio[];
    // The pressable and its host view both carry the props: keep one per card.
    return found.filter((radio, index) => found.findIndex((other) => other.props.accessibilityLabel === radio.props.accessibilityLabel) === index);
  }

  it('shows "30 days" with the switch off or unreadable', async () => {
    const root = await openAt('devotionalLength');
    expect(radios(root).map((radio) => radio.props.accessibilityLabel)).toEqual(['3 days', '7 days', '14 days', '30 days']);
  });

  it('shows the ruled "4 weeks" card with its label, and selecting it stores length 28', async () => {
    mockChapteredSeriesEnabled = true;
    const root = await openAt('devotionalLength');
    const labels = radios(root).map((radio) => radio.props.accessibilityLabel);
    expect(labels).toEqual(['3 days', '7 days', '14 days', '4 weeks. Four weekly chapters. Each week is prepared as you go.']);
    expect(textNodes(root, '4 weeks')).not.toHaveLength(0);
    expect(textNodes(root, 'Four weekly chapters. Each week is prepared as you go.')).not.toHaveLength(0);
    const card = () => radios(root).find((radio) => radio.props.accessibilityLabel.startsWith('4 weeks'))!;
    expect(card().props.accessibilityState.checked).toBe(false);
    await act(async () => { card().props.onPress(); });
    expect(card().props.accessibilityState.checked).toBe(true);
    await settleAutoAdvance();
  });

  it('keeps the cards in place when the switch changes while the step is shown', async () => {
    const root = await openAt('devotionalLength');
    const before = radios(root).map((radio) => radio.props.accessibilityLabel);
    expect(before).toEqual(['3 days', '7 days', '14 days', '30 days']);
    mockChapteredSeriesEnabled = true;
    await act(async () => { mockConfigListeners.forEach((listener) => listener()); });
    expect(radios(root).map((radio) => radio.props.accessibilityLabel)).toEqual(before);
    const last = radios(root).find((radio) => radio.props.accessibilityLabel === '30 days')!;
    await act(async () => { last.props.onPress(); });
    expect(radios(root).find((radio) => radio.props.accessibilityLabel === '30 days')!.props.accessibilityState.checked).toBe(true);
    await settleAutoAdvance();
  });

  it('follows the first config answer when the step opens before it', async () => {
    mockConfigSettled = false;
    const root = await openAt('devotionalLength');
    expect(radios(root).map((radio) => radio.props.accessibilityLabel)).toEqual(['3 days', '7 days', '14 days', '30 days']);
    mockChapteredSeriesEnabled = true;
    mockConfigSettled = true;
    await act(async () => { mockConfigListeners.forEach((listener) => listener()); });
    expect(radios(root).map((radio) => radio.props.accessibilityLabel)).toEqual(['3 days', '7 days', '14 days', '4 weeks. Four weekly chapters. Each week is prepared as you go.']);
  });
  it('freezes on a first "off" answer, so a later refresh cannot swap the cards', async () => {
    mockConfigSettled = false;
    const root = await openAt('devotionalLength');
    mockConfigSettled = true;
    await act(async () => { mockConfigListeners.forEach((listener) => listener()); });
    mockChapteredSeriesEnabled = true;
    await act(async () => { mockConfigListeners.forEach((listener) => listener()); });
    expect(radios(root).map((radio) => radio.props.accessibilityLabel)).toEqual(['3 days', '7 days', '14 days', '30 days']);
  });
});

describe('first-run "6 months from now" step', () => {
  it('offers the choices first, then one line for your own words with the microphone inside', async () => {
    const root = await openAt('aspiration');
    const chip = () => root.root.findAll((n: { props?: { accessibilityRole?: string; accessibilityLabel?: string; onPress?: unknown } }) =>
      n.props?.accessibilityRole === 'checkbox' && n.props?.accessibilityLabel === 'Hearing God clearly' && typeof n.props?.onPress === 'function')[0];

    expect(chip().props.accessibilityState).toEqual({ checked: false });
    await act(async () => { chip().props.onPress(); });
    expect(chip().props.accessibilityState).toEqual({ checked: true });

    const { VoiceInputBar } = jest.requireMock('@/components/VoiceInputBar');
    const [mic] = root.root.findAll((n: { type?: unknown }) => n.type === VoiceInputBar);
    expect(mic.props.inline).toBe(true);
    expect(root.root.findAll((n: { props?: { accessibilityLabel?: string } }) => n.props?.accessibilityLabel === 'In your own words')).not.toHaveLength(0);
    expect(textNodes(root, 'The more you share, the more personal your devotional becomes.')).toHaveLength(0);
  });
});

describe('optional first-run steps', () => {
  const labels = (root: Tree) =>
    ['Skip', 'Skip for now', 'Continue'].filter((label) => textNodes(root, label).length > 0
      || root.root.findAll((n: { props?: { label?: string } }) => n.props?.label === label).length > 0);

  it.each(['readingDuration', 'devotionalLength', 'reminderTime'])('lets the reader accept the answer %s opens with', async (id) => {
    const root = await openAt(id);
    const chosen = root.root.findAll((n: { props?: { accessibilityRole?: string; accessibilityState?: { checked?: boolean } } }) =>
      n.props?.accessibilityRole === 'radio' && n.props.accessibilityState?.checked === true);
    expect(chosen.length).toBeGreaterThan(0);
    // The last question's button makes the series.
    const label = id === 'reminderTime' ? 'Create my series' : 'Continue';
    expect(root.root.findAll((n: { props?: { label?: string } }) => n.props?.label === label).length).toBeGreaterThan(0);
  });

  it('keeps Continue in view, and off, until about-you has an answer', async () => {
    const root = await openAt('aboutMe');
    const button = () => root.root.findAll((n: { props?: { label?: string } }) => n.props?.label === 'Continue')[0] as { props: { disabled?: boolean } };
    expect(button().props.disabled).toBe(true);
    const field = root.root.findAll((n: { type?: unknown }) => n.type === TextInput)[0];
    await act(async () => field.props.onChangeText('A teacher'));
    expect(button().props.disabled).toBe(false);
  });

  it('has one way on, which becomes Continue once a person is added', async () => {
    const root = await openAt('keyPeople');
    expect(labels(root)).toEqual(['Skip for now']);
    const [spouse] = root.root.findAll((n: { props?: { accessibilityLabel?: string; onPress?: unknown } }) =>
      /Spouse/.test(n.props?.accessibilityLabel ?? '') && typeof n.props?.onPress === 'function');
    await act(async () => { spouse.props.onPress(); });
    expect(labels(root)).toEqual(['Continue']);
  });

  it('offers to skip an upcoming event until one is entered', async () => {
    const root = await openAt('upcomingEvent');
    expect(labels(root)).toEqual(['Skip for now']);
  });
});
