import React from 'react';
import { AccessibilityInfo, View } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { Hold } from '@/constants/animations';
import { useAmbientSoundChrome } from '@/lib/ambient-sound-chrome';
import { useStandsAtFoot } from '@/lib/floating-floor';
import { Toast } from '../Toast';

const mockLineStarted = jest.fn();
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  const curve = () => (value: number) => value;
  return {
    __esModule: true,
    default: { View },
    Easing: { bezier: curve, in: curve, inOut: curve, out: curve },
    cancelAnimation: () => {},
    runOnJS: (fn: (...args: unknown[]) => unknown) => fn,
    useAnimatedStyle: (style: () => object) => style(),
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => ({ value }),
    withTiming: (value: unknown) => value,
  };
});
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: true }) }));
jest.mock('@/components/light/TimeLeft', () => ({
  TimeLeft: () => {
    require('react').useEffect(() => { mockLineStarted(); }, []);
    return null;
  },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors, isDark: true }) }));

const undo = { label: 'Undo', onPress: () => {} };
const mount = (element: React.ReactElement) => {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(element); });
  return tree;
};
const wait = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });
const bottomOf = (tree: renderer.ReactTestRenderer) =>
  tree.root.findAll((node) => typeof node.type === 'string').map((node) => Object.assign({}, ...[node.props.style].flat(9).filter(Boolean))).find((style) => style.bottom > 0)?.bottom;

describe('Toast', () => {
  beforeEach(() => { jest.useFakeTimers(); mockLineStarted.mockClear(); });
  afterEach(() => {
    jest.useRealTimers();
    act(() => useAmbientSoundChrome.getState().setPlayerDockHeight(0));
  });

  it('gives a second deletion the whole time to undo', () => {
    const onHide = jest.fn();
    const tree = mount(<Toast message="Note removed" action={undo} onHide={onHide} />);
    wait(Hold.undo - 1000);
    act(() => tree.update(<Toast message="2 items removed" action={undo} onHide={onHide} />));
    expect(mockLineStarted).toHaveBeenCalledTimes(2);
    wait(Hold.undo - 1000);
    expect(onHide).not.toHaveBeenCalled();
    wait(1000);
    expect(onHide).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });

  it('starts again when the same words are a new offer', () => {
    const onHide = jest.fn();
    const tree = mount(<Toast message="Highlighted" offer={1} action={undo} onHide={onHide} />);
    wait(Hold.undo - 1);
    act(() => tree.update(<Toast message="Highlighted" offer={2} action={undo} onHide={onHide} />));
    wait(Hold.undo - 1);
    expect(onHide).not.toHaveBeenCalled();
    act(() => tree.unmount());
  });

  it('leaves sooner when there is nothing to do about it, and shows no line', () => {
    const onHide = jest.fn();
    const tree = mount(<Toast message="John 3:16 copied" onHide={onHide} />);
    wait(Hold.notice);
    expect(onHide).toHaveBeenCalledTimes(1);
    expect(mockLineStarted).not.toHaveBeenCalled();
    act(() => tree.unmount());
  });

  it('is read out by VoiceOver', () => {
    const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    const tree = mount(<Toast message="Saved" onHide={() => {}} />);
    expect(say).toHaveBeenCalledWith('Saved');
    act(() => tree.unmount());
    say.mockRestore();
  });

  it('stands above the music player', () => {
    const tree = mount(<Toast message="Saved" onHide={() => {}} />);
    const before = bottomOf(tree);
    act(() => useAmbientSoundChrome.getState().setPlayerDockHeight(68));
    expect(bottomOf(tree)).toBe(before + 68 + 8);
    act(() => tree.unmount());
  });

  it('stands above a note that was set aside, and comes back down when it is gone', () => {
    const tree = mount(<Toast message="Note deleted" onHide={() => {}} />);
    const before = bottomOf(tree);
    const Dock = ({ shown }: { shown: boolean }) => {
      const onLayout = useStandsAtFoot('note', shown);
      return shown ? <View testID="dock" onLayout={onLayout} /> : null;
    };
    const dock = mount(<Dock shown />);
    act(() => dock.root.findAllByProps({ testID: 'dock' })[0].props.onLayout({ nativeEvent: { layout: { height: 60 } } }));
    expect(bottomOf(tree)).toBe(before + 60 + 8);
    act(() => dock.update(<Dock shown={false} />));
    expect(bottomOf(tree)).toBe(before);
    act(() => { dock.unmount(); tree.unmount(); });
  });

  it('stands above an offer that is still open', () => {
    const tree = mount(<Toast message="Highlighted" onHide={() => {}} />);
    const before = bottomOf(tree);
    act(() => tree.update(<Toast message="Highlighted" raised onHide={() => {}} />));
    expect(bottomOf(tree)).toBeGreaterThanOrEqual(before + 52 + 8);
    act(() => tree.unmount());
  });
});
