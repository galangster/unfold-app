/** Recently deleted lists what was thrown away last first, by a name the reader knows. */
import renderer, { act } from 'react-test-renderer';

(globalThis as any).__noteParams = {};

jest.mock('expo-router', () => {
  const ReactActual = require('react');
  return {
    useRouter: () => ({ canGoBack: () => true, back: jest.fn(), replace: jest.fn(), push: jest.fn() }),
  useSegments: () => [],
  useNavigation: () => ({ getState: () => ({ index: 1, routes: [] }) }),
    useLocalSearchParams: () => (globalThis as any).__noteParams,
    useFocusEffect: (callback: () => void | (() => void)) => {
      ReactActual.useEffect(callback, [callback]);
    },
  };
});

jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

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
    LinearTransition: chainable(),
    Easing: {
      out: () => 'out',
      in: () => 'in',
      inOut: () => 'inOut',
      cubic: 'cubic',
      quad: 'quad',
      linear: 'linear',
      ease: 'ease',
      bezier: () => 'bezier',
    },
    runOnJS: (fn: unknown) => fn,
    useSharedValue: (value: unknown) => ({ value }),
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
jest.mock('@/lib/api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://api.example.test',
  getAuthHeaders: jest.fn(async () => ({ 'Content-Type': 'application/json' })),
}));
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

import RecentlyDeletedScreen from '../../app/(tabs)/(journal)/recently-deleted';
import { useUnfoldStore, type Note } from '@/lib/store';

const DAY = 24 * 60 * 60 * 1000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();
const note = (id: string, title: string, content: string, written: number) => ({
  id, title, content, createdAt: ago(written), updatedAt: ago(written), category: 'general', tags: [], isFavorite: false, scriptureRefs: [],
}) as Note;

it('orders by when each note was deleted, names it by its first line and counts the last day', () => {
  useUnfoldStore.getState().reset();
  useUnfoldStore.setState({
    deletedNotes: [
      { note: note('recent-words', 'Thrown away long ago', '<p>x</p>', 1), deletedAt: ago(29.5) },
      { note: note('old-words', '', '<p>Call Marcus.</p><p>About the lake.</p>', 200), deletedAt: ago(1) },
    ],
  });
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<RecentlyDeletedScreen />); });
  const buttons = () => tree.root.findAll((node) => (
    typeof node.type !== 'string' && /^Restore /.test(node.props.accessibilityLabel ?? '') && node.props.variant
  ));
  expect(buttons().map((node) => node.props.accessibilityLabel)).toEqual(['Restore Call Marcus.', 'Restore Thrown away long ago']);
  expect(tree.root.findAll((node) => node.props.children === '1 day left').length).toBeGreaterThan(0);
  act(() => buttons()[0].props.onPress());
  expect(useUnfoldStore.getState().notes.map(({ content }) => content)).toEqual(['<p>Call Marcus.</p><p>About the lake.</p>']);
  act(() => tree.unmount());
});
