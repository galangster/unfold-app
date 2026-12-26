/** The row of folders above the notes. */
import renderer, { act } from 'react-test-renderer';
import { Touch } from '@/lib/haptics';
import { FolderChips } from '../FolderChips';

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
  { id: 'parent', name: 'Sermons', sortOrder: 0, createdAt: '2026-01-01', updatedAt: '2026-01-01' },
  { id: 'child', name: '2026', parentId: 'parent', sortOrder: 0, createdAt: '2026-01-01', updatedAt: '2026-01-01' },
];

function show(props: Partial<React.ComponentProps<typeof FolderChips>>) {
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(<FolderChips folders={FOLDERS} activeFolderId={null} onSelectFolder={jest.fn()} {...props} />);
  });
  return tree;
}
const byLabel = (tree: renderer.ReactTestRenderer, label: string) => (
  tree.root.findAll((node) => node.props.accessibilityLabel === label && node.props.onPress)[0]
);

it('leads back from a subfolder to the folder it is in', () => {
  const onSelectFolder = jest.fn();
  const onDrillInto = jest.fn();
  const tree = show({ activeFolderId: 'child', currentParentId: 'parent', onSelectFolder, onDrillInto });
  const here = tree.root.findAll((node) => (
    node.props.onPress && node.findAll((child) => child.props.children === 'Sermons').length > 0
  )).at(-1)!;
  act(() => here.props.onPress());
  expect(onDrillInto).toHaveBeenCalledWith('parent');
  expect(onSelectFolder).toHaveBeenCalledWith('parent');
  act(() => tree.unmount());
});

it('offers the favorite notes once there are some, and lights one chip at a time', () => {
  const onPress = jest.fn();
  expect(byLabel(show({}), 'Filter by Favorites')).toBeUndefined();
  const tree = show({ favorites: { active: true, onPress } });
  expect(byLabel(tree, 'Filter by Favorites').props.accessibilityState).toEqual({ selected: true });
  expect(byLabel(tree, 'Filter by All').props.accessibilityState).toEqual({ selected: false });
  act(() => byLabel(tree, 'Filter by Favorites').props.onPress());
  expect(onPress).toHaveBeenCalled();
  act(() => tree.unmount());
});

it('gives one touch for a folder, not two', () => {
  const tap = jest.spyOn(Touch, 'tap').mockImplementation(() => {});
  const onSelectFolder = jest.fn();
  const tree = show({ onSelectFolder });
  act(() => byLabel(tree, 'Filter by All').props.onPress());
  expect(onSelectFolder).toHaveBeenCalledWith(null);
  expect(tap).toHaveBeenCalledTimes(1);
  tap.mockRestore();
  act(() => tree.unmount());
});
