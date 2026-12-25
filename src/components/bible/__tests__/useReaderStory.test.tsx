import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { View } from 'react-native';
import { beginQuestionAbout } from '@/lib/ask-companion';
import { useLampLeads, useReadingBehind } from '@/lib/lamp-leads';
import { useUnfoldStore } from '@/lib/store';
import { useReaderStory } from '../useReaderStory';

const mockRouter = { push: jest.fn(), navigate: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/lib/store', () => ({
  useUnfoldStore: jest.requireActual('zustand').create(() => ({ devotionals: [], currentDevotionalId: 'now', journalEntries: [], notes: [], companionName: null, user: null })),
}));
jest.mock('@/lib/ask-companion', () => ({ beginQuestionAbout: jest.fn() }));
jest.mock('@/lib/haptics');
let mockQa = false;
jest.mock('@/lib/qa-tools', () => ({ isQaToolsEnabled: () => mockQa }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: new Proxy({}, { get: () => '#888888' }) }) }));
jest.mock('@/components/icons', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : () => null) }));
jest.mock('@/components/ui/PressFade', () => ({ PressFade: jest.requireActual('react-native').TouchableOpacity }));
jest.mock('@/components/ui/Sheet', () => ({
  Sheet: ({ visible, children, footer }: { visible: boolean; children: React.ReactNode; footer: React.ReactNode }) => (visible ? <>{children}{footer}</> : null),
}));

const today = new Date().toISOString();
const verses = [1, 2, 10, 11].map((verse) => ({ id: verse, bookId: 23, chapter: 41, verse, text: `Words ${verse}.`, translation: 'BSB' })) as never;
const day = (id: string, dayNumber: number, scriptureReference: string) =>
  ({ id, dayNumber, title: `Day ${dayNumber}`, scriptureReference, isRead: true, isRevealed: true, readAt: id === 'a' ? today : '2025-06-01T08:00:00.000Z' });
const fill = () => useUnfoldStore.setState({
  devotionals: [
    { id: 'now', title: 'Awake at three', currentDay: 1, totalDays: 7, days: [day('a', 1, 'Isaiah 41:10')] },
    { id: 'old', title: 'Quiet', currentDay: 5, totalDays: 7, days: [day('b', 5, 'Isaiah 41:1-2')] },
  ],
  journalEntries: [{ id: 'e', devotionalId: 'old', dayNumber: 5, content: 'He left the light on.' }],
  notes: [{ id: 'n', title: 'Sunday', content: '', createdAt: today, scriptureRefs: [{ reference: '', bookId: 23, chapter: 41, verse: 11 }] }],
} as never);

let back: ReturnType<typeof useReaderStory>['back'];
const onLeaveVerses = jest.fn();
function Reader({ chosen = [], locked = false, inFront = true }: { chosen?: number[]; locked?: boolean; inFront?: boolean }) {
  const story = useReaderStory({ bookId: 23, chapter: 41, bookName: 'Isaiah', verses, translation: 'BSB', chosen: new Set(chosen), locked, inFront, onLeaveVerses });
  back = story.back;
  return <View>{story.line}{story.sheet}</View>;
}
const open = (chosen: number[], locked = false) => {
  const view = render(<Reader chosen={chosen} locked={locked} />);
  fireEvent.press(screen.getByTestId('bible-verse-story'));
  return view;
};

beforeEach(() => { jest.clearAllMocks(); mockQa = false; fill(); useReadingBehind.setState({ reading: null }); });

it('says nothing on verses without a story', () => {
  render(<Reader chosen={[99]} />);
  expect(screen.queryByTestId('bible-verse-story')).toBeNull();
});

it('opens what the reader has with the verses, in place of the tray', () => {
  open([1]);
  expect(onLeaveVerses).toHaveBeenCalled();
  expect(screen.getByText('You and Isaiah 41:1')).toBeTruthy();
  fireEvent.press(screen.getByText('“He left the light on.”'));
  expect(mockRouter.navigate).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/(tabs)/(today)/journal', params: expect.objectContaining({ devotionalId: 'old', dayNumber: '5' }) }));
});

it('takes the words out of an open sheet as the journal locks', () => {
  const view = open([1, 11]);
  expect(screen.getByText('Sunday')).toBeTruthy();
  view.rerender(<Reader locked />);
  expect(screen.queryByText('“He left the light on.”')).toBeNull();
  expect(screen.queryByText('Sunday')).toBeNull();
  expect(screen.getByText('Day 5')).toBeTruthy();
});

it('writes on the page of today’s reading, or begins a note on the verses', () => {
  const view = open([10]);
  fireEvent.press(screen.getByLabelText('Write'));
  expect(mockRouter.navigate).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/(tabs)/(today)/journal', params: expect.objectContaining({ devotionalId: 'now', dayNumber: '1' }) }));
  view.unmount();
  open([1, 2]);
  fireEvent.press(screen.getByLabelText('Write'));
  expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/(tabs)/(journal)/note-detail', params: { startEditing: 'true', bookId: '23', chapter: '41', reference: 'Isaiah 41:1-2' } });
});

it('asks the companion about the verses', () => {
  open([1, 2]);
  fireEvent.press(screen.getByLabelText('Ask the companion'));
  expect(beginQuestionAbout).toHaveBeenCalledWith({ reference: 'Isaiah 41:1-2', text: 'Words 1. Words 2.', translation: 'BSB' }, '(bible)');
  expect(mockRouter.navigate).toHaveBeenCalledWith('/(tabs)/(ask)');
});

it('keeps meditation to itself until it is out', () => {
  const view = open([10]);
  expect(screen.queryByLabelText('Sit with it')).toBeNull();
  view.unmount();
  mockQa = true;
  open([10]);
  fireEvent.press(screen.getByLabelText('Sit with it'));
  expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/meditate', params: { one: 'too-much', devotionalId: 'now', dayNumber: '1' } });
});

it('leads on from the reading of today while it is in front', () => {
  const view = render(<Reader />);
  const { leads } = useLampLeads.getState();
  expect(Object.keys(leads).sort()).toEqual(['(ask)', '(journal)', '(today)']);
  act(() => leads['(ask)']?.go());
  expect(beginQuestionAbout).toHaveBeenCalledWith(expect.objectContaining({ reference: 'Isaiah 41:10', text: 'Words 10.' }), '(bible)');
  view.rerender(<Reader inFront={false} />);
  expect(useLampLeads.getState().leads).toEqual({});
});

it('goes back to the reading that opened the chapter, in its own tab, and only from that chapter', () => {
  render(<Reader />);
  expect(back).toBeNull();
  act(() => useReadingBehind.setState({ reading: { devotionalId: 'old', dayNumber: 5, tab: '(study)', bookId: 23, chapter: 41 } }));
  back?.go();
  expect(mockRouter.navigate).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/(tabs)/(study)/reading', params: expect.objectContaining({ devotionalId: 'old', dayNumber: '5' }) }));
  act(() => useReadingBehind.setState({ reading: { devotionalId: 'gone', dayNumber: 5, tab: '(study)', bookId: 23, chapter: 41 } }));
  expect(back).toBeNull();
  act(() => useReadingBehind.setState({ reading: { devotionalId: 'old', dayNumber: 5, tab: '(study)', bookId: 23, chapter: 41 } }));
  act(() => back?.stay());
  expect(back).toBeNull();
  act(() => useReadingBehind.setState({ reading: { devotionalId: 'old', dayNumber: 5, tab: '(study)', bookId: 23, chapter: 42 } }));
  expect(back).toBeNull();
});

it('is another day’s reading after midnight, on a page left open', () => {
  jest.useFakeTimers({ now: new Date(2026, 5, 20, 23, 50) });
  try {
    useUnfoldStore.setState({ devotionals: [{ id: 'now', title: '', currentDay: 1, totalDays: 1, days: [{ ...day('a', 1, 'Isaiah 41:10'), readAt: new Date().toISOString() }] }] } as never);
    render(<Reader chosen={[10]} />);
    expect(Object.keys(useLampLeads.getState().leads)).not.toEqual([]);
    act(() => { jest.advanceTimersByTime(11 * 60_000); });
    expect(useLampLeads.getState().leads).toEqual({});
  } finally {
    jest.useRealTimers();
  }
});
