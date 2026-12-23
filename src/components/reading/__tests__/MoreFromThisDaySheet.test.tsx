import { act, fireEvent, render } from '@testing-library/react-native';
import type { DevotionalDay } from '@/lib/store';
import { MoreFromThisDaySheet } from '../MoreFromThisDaySheet';

jest.mock('@/components/ui', () => ({
  Sheet: ({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: (dismiss: () => void) => React.ReactNode }) => (
    visible ? children(onClose) : null
  ),
}));
jest.mock('react-native-reanimated', () => ({ __esModule: true, Easing: { bezier: () => (v: number) => v, out: (v: unknown) => v, inOut: (v: unknown) => v } }));
jest.mock('@/components/journal/CrisisResourcesCard', () => ({
  CrisisResourcesCard: () => { const { Text } = require('react-native'); return <Text>Crisis lines</Text>; },
}));
jest.mock('@/hooks/useActNote', () => ({ useActNote: () => 'Marked done.' }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: false, colors: new Proxy({}, { get: () => '#888888' }) }) }));
jest.mock('@/components/icons', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : () => null) }));
jest.mock('@/components/ui/Button', () => ({
  Button: ({ label, onPress }: { label: string; onPress: () => void }) => {
    const { Text } = require('react-native');
    return <Text accessibilityRole="button" onPress={onPress}>{label}</Text>;
  },
}));

const day = (over: Partial<DevotionalDay> = {}) => ({
  dayNumber: 3, title: 'A Quiet Yes', scriptureReference: 'Psalm 27:14', reflectionQuestions: ['One?', 'Two?'],
  crossReferences: [{ reference: 'Isaiah 40:31', text: '' }], act: 'Write one line.', closingPrayer: 'Stay.', isRead: true, ...over,
}) as DevotionalDay;

function open(over: Partial<DevotionalDay> = {}, nextDay: { dayNumber: number; title: string } | null = null, hardDay = false) {
  const calls = {
    onClose: jest.fn(), onWrite: jest.fn(), onScripture: jest.fn(), onActOutcome: jest.fn(), onPrayer: jest.fn(),
    onCompanion: jest.fn(), onShare: jest.fn(), onNextDay: jest.fn(),
  };
  const screen = render(<MoreFromThisDaySheet visible day={day(over)} devotionalId="d" companionLabel="Theo" nextDay={nextDay} hardDay={hardDay} {...calls} />);
  return { screen, calls };
}

describe('More from this day', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('leaves before it opens the choice, and opens only one', () => {
    const { screen, calls } = open();
    fireEvent.press(screen.getByTestId('more-scripture'));
    expect(calls.onClose).toHaveBeenCalledTimes(1);
    expect(calls.onScripture).not.toHaveBeenCalled();
    act(() => { jest.runAllTimers(); });
    expect(calls.onScripture).toHaveBeenCalledWith('Isaiah 40:31');
    expect(calls.onShare).not.toHaveBeenCalled();
  });

  it('holds every way on the page used to lay out', () => {
    const { screen } = open();
    for (const name of ['Write about it', 'Isaiah 40:31', 'Something to do', 'Stay with this prayer', 'Talk with Theo', 'Share']) {
      expect(screen.getByText(name)).toBeTruthy();
    }
    expect(screen.queryByTestId('more-next-day')).toBeNull();
  });

  it('keeps help one tap away on a hard day only', () => {
    expect(open().screen.queryByText('I need help right now')).toBeNull();
    const { screen } = open({}, null, true);
    fireEvent.press(screen.getByText('I need help right now'));
    expect(screen.getByText('Crisis lines')).toBeTruthy();
  });

  it('marks the act in place, then shows its note', () => {
    const { screen, calls } = open();
    fireEvent.press(screen.getByText('I did it'));
    expect(calls.onActOutcome).toHaveBeenCalledWith('done');
    expect(calls.onClose).not.toHaveBeenCalled();
    expect(open({ actOutcome: 'done' }).screen.getByText('Marked done.')).toBeTruthy();
  });

  it('offers the next day when it can be read now', () => {
    const { screen, calls } = open({}, { dayNumber: 4, title: 'The Long Road Home' });
    fireEvent.press(screen.getByTestId('more-next-day'));
    act(() => { jest.runAllTimers(); });
    expect(calls.onNextDay).toHaveBeenCalledWith(4);
  });
});
