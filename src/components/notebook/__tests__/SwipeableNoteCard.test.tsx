/** The card's hidden actions: one card shows them at a time, and a tap on it puts them away. */
import renderer, { act } from 'react-test-renderer';
import type { Note } from '@/lib/store';
import { SwipeableNoteCard } from '../SwipeableNoteCard';

const mockPans: Record<string, (event: Record<string, number>) => void>[] = [];
const mockCards: { onPress: (note: unknown) => void }[] = [];

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  Easing: { bezier: () => 'bezier', out: () => 'out', in: () => 'in', inOut: () => 'inOut', cubic: 'cubic', linear: 'linear', sin: 'sin' },
  FadeIn: { duration: () => ({ easing: () => ({}) }) },
  FadeOut: { duration: () => ({ easing: () => ({}) }) },
  useAnimatedStyle: () => ({}),
  interpolate: () => 0,
  clamp: (value: number, low: number, high: number) => Math.min(high, Math.max(low, value)),
  runOnJS: (fn: unknown) => fn,
  withTiming: (value: unknown) => value,
  useSharedValue: (value: unknown) => jest.requireActual('react').useRef({ value }).current,
}));
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: unknown }) => children,
  Gesture: {
    Pan: () => {
      const handlers: Record<string, never> = {};
      mockPans.push(handlers);
      const pan: Record<string, unknown> = new Proxy({}, {
        get: (_target, name: string) => (handler: never) => { handlers[name] = handler; return pan; },
      });
      return pan;
    },
  },
}));
jest.mock('../NoteCard', () => ({
  noteLabel: (note: { title: string }, folder?: { name: string }) => [note.title, folder?.name].filter(Boolean).join(', '),
  NoteCard: (props: { index: number; onPress: (note: unknown) => void }) => { mockCards[props.index] = props; return null; },
}));
jest.mock('@/components/ui', () => ({ alpha: (color: string) => color }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' } }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors, isDark: true }),
}));

const note = (id: string) => ({ id, title: id, content: '<p>Words</p>', tags: [], scriptureRefs: [] }) as unknown as Note;
const onPress = jest.fn();
const noop = () => undefined;

function show() {
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(
      <>
        {['one', 'two'].map((id, index) => (
          <SwipeableNoteCard key={id} note={note(id)} index={index} onPress={onPress} onShare={noop} onMove={noop} onDelete={noop} />
        ))}
      </>,
    );
  });
  return tree;
}
const swipeOpen = (index: number) => act(() => {
  mockPans[index].onStart({});
  mockPans[index].onUpdate({ translationX: -400 });
  mockPans[index].onEnd({ velocityX: 0 });
});

beforeEach(() => { mockPans.length = 0; mockCards.length = 0; onPress.mockClear(); });

it('closes on a tap while its actions show, and opens the note on the next', () => {
  const tree = show();
  swipeOpen(0);
  act(() => mockCards[0].onPress(note('one')));
  expect(onPress).not.toHaveBeenCalled();
  act(() => mockCards[0].onPress(note('one')));
  expect(onPress).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});

it('puts one card away when another is swiped', () => {
  const tree = show();
  swipeOpen(0);
  swipeOpen(1);
  act(() => mockCards[0].onPress(note('one')));
  expect(onPress).toHaveBeenCalledTimes(1);
  act(() => mockCards[1].onPress(note('two')));
  expect(onPress).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});

it('hands the card the date its list goes by', () => {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<SwipeableNoteCard note={note('one')} index={0} dated="2026-12-01T10:00:00.000Z" onPress={onPress} onShare={noop} onMove={noop} onDelete={noop} />); });
  expect(mockCards[0]).toMatchObject({ dated: '2026-12-01T10:00:00.000Z' });
  act(() => tree.unmount());
});
