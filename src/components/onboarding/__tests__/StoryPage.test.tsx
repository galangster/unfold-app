import React from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { AnswerLine } from '../AnswerLine';
import { StoryPage } from '../StoryPage';

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View },
    useAnimatedStyle: (read: () => object) => read(),
    useSharedValue: (value: number) => jest.requireActual('react').useRef({ value }).current,
    withTiming: (value: unknown) => value,
  };
});
jest.mock('@/constants/animations', () => ({ beat: (n: number) => n, Ease: {}, Narrative: { linger: 1 } }));
jest.mock('@/lib/arrive', () => ({ Arrive: { soft: () => undefined } }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors }) }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: false }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/components/ui/Button', () => ({ Button: () => null }));
jest.mock('../AppearsWhen', () => ({ AppearsWhen: () => null }));

type Tree = renderer.ReactTestRenderer;
const draw = (element: React.ReactElement) => {
  let tree!: Tree;
  act(() => { tree = renderer.create(element); });
  return tree;
};
const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
const os = Platform.OS;
beforeEach(() => { jest.useFakeTimers(); say.mockClear(); });
afterEach(() => { jest.useRealTimers(); Platform.OS = os; });

it('reads another verse to VoiceOver on a double tap', () => {
  Platform.OS = 'ios';
  const onAnother = jest.fn();
  const tree = draw(<StoryPage headline="Thirty-one thousand verses." onAnother={onAnother} onWords={jest.fn()} onContinue={jest.fn()} />);
  const field = tree.root.findAll((node) => (node.type as unknown) === 'View' && node.props.accessibilityHint === 'Reads one of them')[0];
  act(() => field.props.onAccessibilityTap());
  expect(onAnother).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});

it('says a verse that a finger found, and gives a long one the room it needs', () => {
  const verse = { reference: '2 Chronicles 16:9', text: 'For the eyes of the LORD roam to and fro over all the earth' };
  const page = (found: typeof verse | null) => <StoryPage headline="Thirty-one thousand verses." verse={found as never} onWords={jest.fn()} onContinue={jest.fn()} />;
  const tree = draw(page(verse));
  expect(say).toHaveBeenCalledWith(`${verse.reference}. ${verse.text}`);
  const isTall = () => tree.root.findAll((node) => node.props.style?.minHeight === 480).length > 0;
  const scripture = tree.root.findAll((node) => node.props.pointerEvents === 'none' && node.props.onLayout)[0];
  act(() => scripture.props.onLayout({ nativeEvent: { layout: { height: 479.4 } } }));
  expect(isTall()).toBe(false);
  act(() => jest.advanceTimersByTime(10));
  expect(isTall()).toBe(true);
  act(() => tree.update(page(null)));
  // Still there while the verse goes.
  expect(isTall()).toBe(true);
  act(() => jest.advanceTimersByTime(10));
  expect(isTall()).toBe(false);
  act(() => tree.unmount());
});

it('says the verse of an answer once, after a pause, and not again when its page comes back', () => {
  Platform.OS = 'ios';
  const alone = { n: 24212, says: 'And surely I am with you always' };
  const tree = draw(<AnswerLine verse={undefined} />);
  act(() => tree.update(<AnswerLine verse={alone} typed="I" />));
  act(() => jest.advanceTimersByTime(1000));
  act(() => tree.update(<AnswerLine verse={alone} typed="I run" />));
  act(() => jest.advanceTimersByTime(1000));
  // Not over the letters being typed.
  expect(say).not.toHaveBeenCalled();
  act(() => jest.advanceTimersByTime(1500));
  expect(say).toHaveBeenCalledTimes(1);
  expect(say.mock.calls[0][0]).toBe('And surely I am with you always Matthew 28:20');
  act(() => tree.unmount());
  say.mockClear();
  const back = draw(<AnswerLine verse={alone} />);
  act(() => jest.advanceTimersByTime(1500));
  expect(say).not.toHaveBeenCalled();
  act(() => back.unmount());
});
