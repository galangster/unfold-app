/**
 * The sheet that moves a note: folders inside folders can be reached (WR-08),
 * and a new folder is asked for only once this sheet has left.
 */
import renderer, { act } from 'react-test-renderer';
import { MoveFolderSheet } from '../MoveFolderSheet';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

jest.mock('phosphor-react-native', () => new Proxy({}, {
  get: (_target, name) => {
    if (name === '__esModule') return true;
    const { View } = require('react-native');
    return (props: Record<string, unknown>) => <View testID={`icon-${String(name)}`} {...props} />;
  },
}));

jest.mock('react-native-gesture-handler', () => {
  const { View } = require('react-native');
  return {
    GestureHandlerRootView: View,
    GestureDetector: ({ children }: { children: unknown }) => children,
    Gesture: {
      Pan: () => {
        // Chainable builder: every method returns the same proxy.
        const proxy: unknown = new Proxy({}, { get: () => () => proxy });
        return proxy;
      },
    },
  };
});

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View },
    FadeIn: { duration: () => ({ easing: () => ({}) }) },
    FadeOut: { duration: () => ({ easing: () => ({}) }) },
    Easing: { bezier: () => (value: number) => value, out: () => 'out', in: () => 'in', inOut: () => 'inOut', cubic: 'cubic' },
    useAnimatedStyle: (factory: () => unknown) => factory(),
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => ({ value }),
    withDelay: (_d: number, a: unknown) => a,
    withRepeat: (a: unknown) => a,
    withSequence: (...a: unknown[]) => a[a.length - 1],
    withSpring: (v: unknown) => v,
    withTiming: (v: unknown) => v,
    runOnJS: (fn: (...args: unknown[]) => unknown) => fn,
    LinearTransition: { springify: () => ({ damping: () => ({ stiffness: () => ({}) }) }) },
  };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaView: require('react-native').View,
}));

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    isDark: false,
    colors: new Proxy({}, { get: () => '#888888' }),
  }),
}));

jest.mock('@/components/ui', () => ({
  alpha: (c: string) => c,
  Sheet: ({ children, visible }: { children: unknown; visible: boolean }) => {
    const { View } = require('react-native');
    return visible ? <View testID="sheet">{children}</View> : null;
  },
}));

const FOLDERS = [
  { id: 'parent', name: 'Sermons', createdAt: '2026-01-01', updatedAt: '2026-01-01' },
  { id: 'child', name: '2026', parentId: 'parent', createdAt: '2026-01-01', updatedAt: '2026-01-01' },
] as never[];

describe('MoveFolderSheet (WR-08)', () => {
  it('renders the drill-in chevron while folders can be reordered', () => {
    let tree: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <MoveFolderSheet
          visible
          onClose={jest.fn()}
          folders={FOLDERS}
          onSelect={jest.fn()}
          onReorder={jest.fn()}
        />,
      );
    });
    const chevrons = tree!.root.findAllByProps({ accessibilityLabel: 'View subfolders of Sermons' });
    expect(chevrons.length).toBeGreaterThan(0);
    act(() => tree!.unmount());
  });

  it('still renders the chevron in the plain picker configuration', () => {
    let tree: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <MoveFolderSheet visible onClose={jest.fn()} folders={FOLDERS} onSelect={jest.fn()} />,
      );
    });
    expect(tree!.root.findAllByProps({ accessibilityLabel: 'View subfolders of Sermons' }).length).toBeGreaterThan(0);
    act(() => tree!.unmount());
  });

  // VoiceOver reads the row as one element, so the arrow drawn inside it can
  // only be reached as an action of the row.
  it('offers subfolders as an action of the row', () => {
    let tree: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <MoveFolderSheet visible onClose={jest.fn()} folders={FOLDERS} onSelect={jest.fn()} />,
      );
    });
    const row = tree!.root.findAllByProps({ accessibilityLabel: 'Move to Sermons' })[0];
    expect(row.props.accessibilityActions.map((a: { name: string }) => a.name)).toEqual(['drillIn']);
    act(() => tree!.unmount());
  });

  it('asks for a new folder in the folder being looked into, after it has closed', () => {
    jest.useFakeTimers();
    const calls: string[] = [];
    const onCreateFolder = jest.fn(() => { calls.push('create'); });
    let tree: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <MoveFolderSheet
          visible
          onClose={() => { calls.push('close'); }}
          folders={FOLDERS}
          onSelect={jest.fn()}
          onCreateFolder={onCreateFolder}
        />,
      );
    });
    act(() => tree!.root.findAllByProps({ accessibilityLabel: 'View subfolders of Sermons' })[0].props.onPress());
    act(() => tree!.root.findAllByProps({ accessibilityLabel: 'Create new folder' })[0].props.onPress());
    expect(calls).not.toContain('create');
    act(() => { jest.runAllTimers(); });
    expect(calls).toEqual(['close', 'create']);
    expect(onCreateFolder).toHaveBeenCalledWith('parent');
    act(() => tree!.unmount());
    jest.useRealTimers();
  });

  it('keeps a new order when the reader looks into a subfolder', () => {
    const onReorder = jest.fn();
    const folders = [...FOLDERS, { id: 'second', name: 'Prayers', sortOrder: 1, createdAt: '2026-01-01', updatedAt: '2026-01-01' }] as never[];
    let tree: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <MoveFolderSheet visible onClose={jest.fn()} folders={folders} onSelect={jest.fn()} onReorder={onReorder} />,
      );
    });
    const row = tree!.root.findAllByProps({ accessibilityLabel: 'Move to Sermons' })[0];
    const down = row.props.accessibilityActions.find((a: { label: string }) => /down/i.test(a.label));
    act(() => row.props.onAccessibilityAction({ nativeEvent: { actionName: down.name } }));
    expect(onReorder).not.toHaveBeenCalled();
    act(() => tree!.root.findAllByProps({ accessibilityLabel: 'View subfolders of Sermons' })[0].props.onPress());
    expect(onReorder).toHaveBeenCalledWith(['second', 'parent']);
    act(() => tree!.unmount());
  });
});
