/** A spoken prayer reaches the list once, whole, or not at all. Drives the real screen and the real voice bar. */
import React from 'react';
import { TextInput } from 'react-native';

// react-test-renderer types are not installed in this app; keep this aligned
// with the existing component-test pattern.
const renderer = require('react-test-renderer');
const { act } = renderer;

(globalThis as any).__journalParams = { devotionalId: 'dev-1', dayNumber: '1' };

jest.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
  useRouter: () => ({ canGoBack: () => true, back: jest.fn(), replace: jest.fn(), push: jest.fn() }),
  useLocalSearchParams: () => (globalThis as any).__journalParams,
  // Today-flow mount: closeJournal reads segments + the enclosing stack state.
  useSegments: () => ['(tabs)', '(today)', 'journal'],
  useNavigation: () => ({ getState: () => ({ index: 1, routes: [] }) }),
}));

jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});

jest.mock('react-native-keyboard-controller', () => {
  const { ScrollView } = require('react-native');
  return { KeyboardAwareScrollView: ScrollView };
});

jest.mock('@/hooks/useAccessibility', () => ({
  useAccessibleAnimation: () => ({
    reducedMotion: true,
    entering: () => undefined,
    exiting: () => undefined,
  }),
}));

jest.mock('react-native-reanimated', () => {
  const { View, Text: RNText } = require('react-native');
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
    FadeInDown: chainable(),
    FadeOut: chainable(),
    Easing: { bezier: () => (value: number) => value, out: () => 'out', in: () => 'in', inOut: () => 'inOut', cubic: 'cubic' },
    useSharedValue: (value: unknown) => require('react').useRef({ value }).current,
    useAnimatedStyle: () => ({}),
    withSpring: (value: unknown) => value,
    withTiming: (value: unknown) => value,
    withSequence: (value: unknown) => value,
    withDelay: (_delay: number, value: unknown) => value,
    interpolateColor: () => '#000000',
    useReducedMotion: () => true,
  };
});

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

// Every icon renders as a host component named after itself.
jest.mock('@/components/icons', () =>
  new Proxy({}, { get: (_target, prop) => (typeof prop === 'string' ? prop : undefined) }),
);

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    colors: new Proxy({}, { get: (_target, prop) => (typeof prop === 'string' ? '#888888' : undefined) }),
    isDark: true,
  }),
}));

// The writing desk's source page reads the reader's passage.
jest.mock('@/lib/bible-api', () => ({
  fetchVerseLocal: jest.fn(async () => null),
  fetchVerse: jest.fn(async () => null),
}));
jest.mock('@/lib/network-error-handler', () => ({ isOnline: jest.fn(async () => true) }));
jest.mock('@/lib/api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://api.example.test',
  getAuthHeaders: jest.fn(async () => ({ 'Content-Type': 'application/json' })),
  sanitizeForPrompt: (value: string) => value,
}));
jest.mock('@/lib/rate-limit', () => ({
  checkRateLimit: jest.fn(async () => ({ allowed: true })),
  incrementRateLimit: jest.fn(),
}));
jest.mock('@/lib/logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('@/components/PremiumFeatureSheet', () => ({ PremiumFeatureSheet: () => null }));
jest.mock('@/components/ExclusiveOfferSheet', () => ({ ExclusiveOfferSheet: () => null }));
const mockHandlers: { name: string; handler: (event?: any) => void }[] = [];
const hear = (transcript: string) => act(async () => {
  for (const { name, handler } of [...mockHandlers]) if (name === 'result') handler({ isFinal: false, results: [{ transcript }] });
});
jest.mock('expo-speech-recognition', () => ({
  ExpoSpeechRecognitionModule: { requestPermissionsAsync: async () => ({ granted: true }), start: jest.fn(), stop: jest.fn() },
  useSpeechRecognitionEvent: (name: string, handler: (event?: any) => void) => {
    require('react').useEffect(() => {
      const entry = { name, handler };
      mockHandlers.push(entry);
      return () => { mockHandlers.splice(mockHandlers.indexOf(entry), 1); };
    });
  },
}));
jest.mock('@/lib/voice-audio-session', () => ({
  acquireSpeechRecognitionSession: () => ({ configure: async () => true, isActive: () => true, release: jest.fn() }),
}));
jest.mock('@/hooks/useGlobalAudioPlayer', () => ({ pauseForVoiceInput: () => false, resumeAfterVoiceInput: async () => undefined }));
jest.mock('@/components/ui', () => ({ alpha: (color: string) => color }));
jest.mock('@/hooks/useCreationGate', () => ({
  useCreationGate: () => ({ gate: () => true, showExclusiveOffer: false, dismissOffer: jest.fn() }),
}));
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => 'granted' }));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => jest.fn()) }));
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@/lib/sync-ids', () => ({
  newId: jest.fn(() => `test-id-${Math.random().toString(36).slice(2, 8)}`),
  compositeId: jest.fn((...parts: unknown[]) => parts.join(':')),
}));
jest.mock('@/lib/mmkv-storage', () => {
  const store = new Map<string, string>();
  return {
    mmkvStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
      removeItem: (key: string) => { store.delete(key); },
    },
    getDeviceId: () => 'test-device-id',
    getSharedEncryptionKey: () => 'test-key',
    isRecoverySession: () => false,
  };
});

import JournalScreen from '../../app/(tabs)/(today)/journal';
import { useUnfoldStore } from '@/lib/store';
import { beginLocalResetSession, endLocalResetSession } from '@/lib/sync-session-fence';


const pressable = (tree: any, label: string) =>
  tree.root.findAll((node: any) => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function')[0];
const press = async (tree: any, label: string) => act(async () => {
  pressable(tree, label).props.onPress();
  // Permission, then the audio session, before it listens.
  for (let tick = 0; tick < 10; tick += 1) await Promise.resolve();
});
const prayers = () => useUnfoldStore.getState().journalEntries.flatMap((entry) => (entry.prayerRequests ?? []).map((prayer) => prayer.text));

/** Opens the prayer field, types a name and starts speaking. */
async function speakPrayer() {
  let tree: any;
  await act(async () => { tree = renderer.create(<JournalScreen />); });
  const add = tree.root.findAll((node: any) => typeof node.props.onPress === 'function' && node.findAll((child: any) => child.props.children === 'Add a prayer').length > 0).at(-1);
  await act(async () => { add.props.onPress(); });
  await act(async () => {
    tree.root.findAll((node: any) => node.type === TextInput && node.props.accessibilityLabel === 'New prayer request')[0].props.onChangeText('For Sam');
  });
  await press(tree, 'Tap to speak');
  await hear('and his mother');
  return tree;
}

describe('a prayer that is spoken', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    useUnfoldStore.getState().reset();
  });
  afterEach(() => jest.useRealTimers());

  it('is added once and whole when the screen closes mid-sentence', async () => {
    const tree = await speakPrayer();
    await act(async () => tree.unmount());
    expect(prayers()).toEqual(['For Sam and his mother']);
  });

  it('is added once and whole when Done closes the screen', async () => {
    useUnfoldStore.setState({
      journalEntries: [{ id: 'e', devotionalId: 'dev-1', dayNumber: 1, content: 'Written before', createdAt: '2026-09-01T00:00:00.000Z', updatedAt: '2026-09-01T00:00:00.000Z' }],
    });
    const tree = await speakPrayer();
    await press(tree, 'Done');
    await act(async () => tree.unmount());
    expect(prayers()).toEqual(['For Sam and his mother']);
  });

  it('leaves the field its own buttons only once the words are in it or dropped', async () => {
    const tree = await speakPrayer();
    expect(pressable(tree, 'Add prayer')).toBeUndefined();
    await press(tree, 'Cancel voice input');
    await press(tree, 'Tap to speak');
    await hear('and Ruth');
    await press(tree, 'Accept voice input');
    await act(async () => { jest.advanceTimersByTime(2000); });
    await press(tree, 'Add prayer');
    await act(async () => tree.unmount());
    expect(prayers()).toEqual(['For Sam and Ruth']);
  });

  it('waits with the rest of the page in Recently Deleted when its series is deleted before it is added', async () => {
    useUnfoldStore.setState({ devotionals: [{ id: 'dev-1', title: 'Series', totalDays: 1, currentDay: 1, days: [], createdAt: '2026-09-01T00:00:00.000Z' }] as never });
    const tree = await speakPrayer();
    await press(tree, 'Cancel voice input');
    act(() => useUnfoldStore.getState().removeDevotional('dev-1'));
    await act(async () => tree.unmount());
    expect(useUnfoldStore.getState().journalEntries).toEqual([]);
    expect(useUnfoldStore.getState().deletedNotes.map(({ note }) => note.content.includes('For Sam'))).toEqual([true]);
  });

  it('is not added after everything is erased', async () => {
    const tree = await speakPrayer();
    await press(tree, 'Cancel voice input');
    act(() => {
      const reset = beginLocalResetSession();
      useUnfoldStore.getState().reset();
      endLocalResetSession(reset);
    });
    await act(async () => tree.unmount());
    expect(useUnfoldStore.getState().journalEntries).toEqual([]);
  });
});
