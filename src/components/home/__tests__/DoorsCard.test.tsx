import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';

const mockRouter = { push: jest.fn() };
jest.mock('expo-image', () => ({ Image: 'Image' }));
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const chain: Record<string, unknown> = {};
  for (const step of ['duration', 'delay', 'easing']) chain[step] = () => chain;
  return { __esModule: true, default: { View }, Easing: new Proxy({}, { get: () => () => (t: number) => t }), FadeIn: chain, FadeInDown: chain, FadeOut: chain, FadeOutDown: chain };
});
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: false, entering: () => undefined, exiting: () => undefined }) }));
jest.mock('@/lib/theme', () => ({ AlwaysDarkTheme: ({ children }: { children: unknown }) => children, useTheme: () => ({ isDark: true, colors: jest.requireActual('@/constants/colors').DarkColors }) }));
jest.mock('@/lib/haptics');
const mockState = { devotionals: [], currentDevotionalId: null, checkIns: [], bibleHighlights: Array(4).fill({ bookId: 19 }) };
jest.mock('@/lib/store', () => ({ useUnfoldStore: (read: (state: unknown) => unknown) => read(mockState) }));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { DoorsCard } from '../DoorsCard';
/* eslint-enable import/first */

let tree: ReactTestRenderer;
const draw = (onChooseOther?: () => void) => act(() => { tree = renderer.create(<DoorsCard onChooseOther={onChooseOther} />); });
const button = (label: string) => tree.root.findAll((node) => node.props.label === label && node.props.onPress)[0];
beforeEach(() => { jest.useFakeTimers({ now: new Date(2027, 4, 12) }); jest.clearAllMocks(); });
afterEach(() => { act(() => tree.unmount()); jest.useRealTimers(); });

it('says which door is first for them, and leads to it', () => {
  draw();
  expect(JSON.stringify(tree.toJSON())).toContain('Trust, and four more picked for you.');
  act(() => { button('See what’s next').props.onPress(); });
  expect(mockRouter.push).toHaveBeenCalledWith('/doors');
  expect(button('Choose my own')).toBeUndefined();
});

it('keeps the other way on where Today has no other', () => {
  const other = jest.fn();
  draw(other);
  act(() => { button('Choose my own').props.onPress(); });
  expect(other).toHaveBeenCalledTimes(1);
});
