import type { WrittenDay } from '@/lib/journal-days';
import { useHeldWhileAway } from '@/hooks/useHeldWhileAway';
import { WrittenWeek } from '../WrittenWeek';

const renderer = require('react-test-renderer');
const { act } = renderer;

const mockSoft = jest.fn();
jest.mock('@/lib/haptics', () => ({ Touch: { soft: () => mockSoft() } }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: false }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: { accent: 'gold' } }) }));
jest.mock('@/components/light/useLight', () => ({ useLight: () => ({ light: 'gold', mode: 'dark' }) }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: 'View' },
  Easing: { bezier: jest.fn(), inOut: jest.fn(), out: jest.fn(), in: jest.fn() },
  cancelAnimation: jest.fn(),
  useSharedValue: (value: unknown) => ({ value }),
  useAnimatedStyle: () => ({}),
  withDelay: (_: number, to: unknown) => to,
  withTiming: (to: unknown) => to,
}));

const day = (key: string, entryId?: string): WrittenDay => ({ key, initial: 'W', weekday: 'Wednesday', isToday: false, entryId });

describe('the lights of the week', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockSoft.mockClear();
  });
  afterEach(() => jest.useRealTimers());

  it('lights a day written in front of the reader once, also after midnight moved the week along', () => {
    let tree: any;
    const show = (days: WrittenDay[]) => act(() => {
      if (tree) tree.update(<WrittenWeek days={days} onOpen={jest.fn()} />);
      else tree = renderer.create(<WrittenWeek days={days} onOpen={jest.fn()} />);
    });
    const settle = () => act(() => { jest.runAllTimers(); });
    show([day('22'), day('23', 'wednesday')]);
    settle();
    show([day('23', 'wednesday'), day('24')]);
    settle();
    expect(mockSoft).not.toHaveBeenCalled();
    show([day('23', 'wednesday'), day('24', 'thursday')]);
    settle();
    expect(mockSoft).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });

  it('stands still while its screen is behind another', () => {
    const seen: string[] = [];
    const Page = ({ value, inFront }: { value: string; inFront: boolean }) => {
      seen.push(useHeldWhileAway(value, inFront));
      return null;
    };
    let tree: any;
    act(() => { tree = renderer.create(<Page value="empty" inFront />); });
    act(() => tree.update(<Page value="written" inFront={false} />));
    expect(seen.at(-1)).toBe('empty');
    act(() => tree.update(<Page value="written" inFront />));
    expect(seen.at(-1)).toBe('written');
    act(() => tree.update(<Page value="more" inFront={false} />));
    expect(seen.at(-1)).toBe('written');
  });
});
