import { act, fireEvent, render } from '@testing-library/react-native';
import { CompanionLookOptions } from '../CompanionLookOptions';
import { useCompanionLook } from '@/lib/companion-look';

const mockPan: Record<string, (event: object, isDone?: boolean) => void> = {};
jest.mock('react-native-gesture-handler', () => {
  const pan: object = new Proxy({}, {
    get: (_target, name: string) => (value: never) => {
      if (/^on[A-Z]/.test(name)) mockPan[name] = value;
      return pan;
    },
  });
  return { Gesture: { Pan: () => pan }, GestureDetector: ({ children }: { children: React.ReactNode }) => children };
});
jest.mock('react-native-reanimated', () => {
  const { useRef } = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (part: unknown) => part },
    Easing: { bezier: () => undefined, inOut: () => undefined, out: () => undefined },
    ReduceMotion: { Never: 'never' },
    runOnJS: (call: unknown) => call,
    useAnimatedStyle: (style: () => object) => style(),
    useReducedMotion: () => false,
    useSharedValue: (value: unknown) => useRef({ value }).current,
    withTiming: (value: unknown) => value,
  };
});
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors, isDark: true }) }));
jest.mock('@/lib/haptics');
jest.mock('@/hooks/useLowPowerMode', () => ({ useLowPowerMode: () => false }));
jest.mock('@/components/companion/CompanionAvatar', () => ({ CompanionAvatar: () => null }));

const look = () => useCompanionLook.getState();

describe('choosing how the companion looks', () => {
  beforeEach(() => act(() => look().reset()));

  it('names every shape and color for a screen reader, and keeps what is tapped', () => {
    const view = render(<CompanionLookOptions />);
    const radio = (name: string) => view.getByRole('radio', { name });
    expect(radio('Light').props.accessibilityState.checked).toBe(true);
    fireEvent.press(radio('Sheep'));
    fireEvent.press(radio('Blue'));
    expect(look()).toMatchObject({ shape: 'lamb', tone: 'sky' });
    expect(radio('Sheep').props.accessibilityState.checked).toBe(true);
  });

  it('saves a shape only once the finger lets go', () => {
    const view = render(<CompanionLookOptions />);
    act(() => {
      mockPan.onStart({});
      mockPan.onUpdate({ translationX: -210 });
    });
    expect(view.getByRole('radio', { name: 'Star' }).props.accessibilityState.checked).toBe(true);
    expect(look().shape).toBe('pearl');
    act(() => mockPan.onFinalize({ translationX: -210, velocityX: 0 }, true));
    expect(look().shape).toBe('star');
  });

  it('goes back when the slide is taken over by something else', () => {
    const view = render(<CompanionLookOptions />);
    act(() => {
      mockPan.onStart({});
      mockPan.onUpdate({ translationX: -210 });
    });
    act(() => mockPan.onFinalize({ translationX: -210, velocityX: 0 }, false));
    expect(look().shape).toBe('pearl');
    expect(view.getByRole('radio', { name: 'Light' }).props.accessibilityState.checked).toBe(true);
  });

  it('offers a halo only to a shape that wears one', () => {
    const view = render(<CompanionLookOptions />);
    expect(view.getByRole('radio', { name: 'Laurel' })).toBeTruthy();
    fireEvent.press(view.getByRole('radio', { name: 'Star' }));
    expect(view.queryByRole('radio', { name: 'Laurel' })).toBeNull();
    expect(view.getByText('Star shines without a halo.')).toBeTruthy();
  });
});
