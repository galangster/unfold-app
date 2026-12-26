import renderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { BackHandler, StyleSheet, TextInput } from 'react-native';

const mockRouter = { replace: jest.fn(), dismissTo: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => mockParams }));
jest.mock('react-native-reanimated', () => {
  const { View, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const { useRef } = jest.requireActual<typeof import('react')>('react');
  const chain: Record<string, unknown> = {};
  for (const step of ['duration', 'delay', 'easing']) chain[step] = () => chain;
  return {
    __esModule: true,
    default: { View, Text, createAnimatedComponent: (component: unknown) => component },
    Easing: new Proxy({}, { get: () => () => (t: number) => t }),
    FadeIn: chain, FadeInDown: chain, FadeOut: chain, FadeOutDown: chain,
    interpolateColor: () => '#FFFFFF',
    runOnJS: (fn: unknown) => fn,
    useAnimatedReaction: (read: () => unknown, then: (now: unknown, before: unknown) => void) => {
      const before = useRef<unknown>(null);
      const now = read();
      jest.requireActual<typeof import('react')>('react').useEffect(() => { then(now, before.current); before.current = now; }, [now]); // eslint-disable-line react-hooks/exhaustive-deps
    },
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => useRef({ value }).current,
    withTiming: (value: unknown) => value,
  };
});
const mockPan: Record<string, (event: { x: number; y: number }) => void> = {};
jest.mock('react-native-gesture-handler', () => {
  const made = (into: Record<string, unknown>) => {
    const chain: object = new Proxy({}, { get: (_, key: string) => (value: unknown) => { into[key] = value; return chain; } });
    return chain;
  };
  return { Gesture: { Pan: () => made(mockPan), Tap: () => made({}), Race: () => ({}) }, GestureDetector: ({ children }: { children: unknown }) => children };
});
jest.mock('react-native-keyboard-controller', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { KeyboardStickyView: View, KeyboardAwareScrollView: View };
});
const NOTCH = 59;
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }) }));
let mockStill = false;
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockStill, entering: () => undefined, exiting: () => undefined }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: jest.requireActual('@/constants/colors').DarkColors }) }));
const mockFelt: string[] = [];
jest.mock('@/lib/haptics', () => ({ Touch: new Proxy({}, { get: (_, name: string) => () => { mockFelt.push(name); } }) }));
jest.mock('@/lib/logger', () => ({ logger: { warn: jest.fn(), log: jest.fn() } }));
let mockChapters = false;
jest.mock('@/hooks/useChapteredSeriesEnabled', () => ({ useChapteredSeriesSwitch: () => ({ enabled: mockChapters, settled: true }) }));
const mockAsk = jest.fn();
jest.mock('@/lib/devotional-service', () => ({ generateDiagnosticQuestions: (...given: unknown[]) => mockAsk(...given) }));
let mockCurrent = true;
jest.mock('@/lib/sync-session-fence', () => ({ captureSyncSession: () => 1, isSyncSessionCurrent: () => mockCurrent }));
const mockForget = jest.fn();
jest.mock('@/lib/series-replacement', () => ({ forgetReplacedSeriesUnlessPending: () => mockForget() }));
const mockKept = jest.fn(async (_answers: unknown) => true);
jest.mock('@/lib/new-series', () => ({ NEEDS_SUBJECT: ['book_study', 'character_study'], requestNewSeries: (answers: unknown) => mockKept(answers) }));
const mockSetDraft = jest.fn();
let mockUser: Record<string, unknown> = {};
jest.mock('@/lib/store', () => ({ useUnfoldStore: { getState: () => ({ user: mockUser, newSeriesLifeDraft: null, setNewSeriesLifeDraft: mockSetDraft }) } }));
jest.mock('@/components/LifeContextInput', () => {
  const { TextInput: Field } = jest.requireActual<typeof import('react-native')>('react-native');
  return { LifeContextInput: ({ value, onChangeText }: { value: string; onChangeText: (text: string) => void }) => <Field testID="life" value={value} onChangeText={onChangeText} /> };
});
jest.mock('@/components/VoiceInputBar', () => ({ VoiceInputBar: 'VoiceInputBar' }));
jest.mock('@/components/journal/CrisisHelp', () => ({ CrisisHelp: 'CrisisHelp' }));
jest.mock('../StudySheet', () => ({ StudySheet: 'StudySheet' }));
const mockPlayed: string[] = [];
jest.mock('@/lib/path-sounds', () => ({ pathSounds: new Proxy({}, { get: (_, name: string) => () => { mockPlayed.push(name); } }) }));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { Size } from '@/constants/spacing';
import { pathPage, wordSpots } from '@/lib/path-land';
import { NewSeries } from '../NewSeries';
/* eslint-enable import/first */

let tree: ReactTestRenderer;
const draw = () => act(() => { tree = renderer.create(<NewSeries />); });
const labelled = (label: string) => tree.root.findAll((node) => node.props.label === label || (node.props.accessibilityLabel === label && node.props.onPress));
const press = async (label: string) => { await act(async () => { labelled(label)[0].props.onPress(); }); };
const pass = async (ms: number) => { await act(async () => { jest.advanceTimersByTime(ms); }); };
const heading = () => tree.root.findAll((node) => node.props.accessibilityRole === 'header' && typeof node.type === 'string').map((node) => [node.props.children].flat().join(''))[0];
const write = (text: string) => act(() => { tree.root.findByProps({ testID: 'life' }).props.onChangeText(text); });
const question = { question: 'What would it cost?', subtext: '', chips: ['Being needed', 'Money'] };

let pressBack: () => unknown;
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockParams = {};
  mockStill = false;
  mockCurrent = true;
  mockChapters = false;
  mockPlayed.length = 0;
  mockFelt.length = 0;
  mockUser = { devotionalLength: 7, readingDuration: 15 };
  mockAsk.mockResolvedValue(null);
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation(((_: string, back: () => unknown) => { pressBack = back; return { remove: jest.fn() }; }) as never);
});
afterEach(() => { act(() => tree.unmount()); jest.useRealTimers(); });

it('goes from a word, through what is going on and how far, to the writing', async () => {
  draw();
  expect(heading()).toBe('Where shall we walk?');
  await press('Rest');
  await press('Walk toward rest');
  expect(heading()).toBe('What’s going on?');
  write('A new job');
  await press('Continue');
  await pass(5200);
  expect(heading()).toBe('How far shall we walk?');
  await press('Write my series');
  expect(mockKept).toHaveBeenCalledWith({ theme: 'rest', type: undefined, subject: undefined, situation: 'A new job', answered: undefined, days: 7, minutes: 15 });
  expect(mockRouter.replace).toHaveBeenCalledWith('/generating');
});

it('keeps its heading and its words where they belong on a phone with a notch', () => {
  draw();
  /** How far down the screen it starts. A box that is placed looks past its parent's padding, so a padding on the way counts for nothing. */
  const down = (node: ReactTestInstance | null): number => {
    if (!node) return 0;
    const style = typeof node.type === 'string' ? StyleSheet.flatten(node.props.style) : undefined;
    return (style?.position === 'absolute' && typeof style.top === 'number' ? style.top : 0) + down(node.parent);
  };
  const title = tree.root.findAll((node) => node.props.accessibilityRole === 'header' && typeof node.type === 'string')[0];
  expect(down(title)).toBe(NOTCH + Size.action);
  // The words are placed on the land, which fills the screen from its very top.
  const [word] = tree.root.findAll((node) => node.props.accessibilityLabel === 'Trust' && typeof node.type === 'string');
  const [spot] = wordSpots(pathPage(750, 1334, 34 + 184), 6, 34 + 128);
  expect(down(word)).toBe(spot.y - Size.touch / 2);
});

it('gives each step one touch of its own', async () => {
  draw();
  const felt = async (label: string) => { mockFelt.length = 0; await press(label); return [...mockFelt]; };
  expect(await felt('Just guide me')).toEqual(['press']);
  write('A new job');
  expect(await felt('Continue')).toEqual(['lit']);
  await pass(5200);
  expect(await felt('Write my series')).toEqual(['opens']);
});

it('comes in through a door with its word already chosen, and goes back out to it', async () => {
  mockParams = { door: 'tent' };
  draw();
  expect(heading()).toBe('What’s going on?');
  act(() => { pressBack(); });
  expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/doors', params: { from: 'tent' } });
  await press('Skip for now');
  await press('Write my series');
  expect(mockKept.mock.calls[0][0]).toMatchObject({ theme: 'rest', type: undefined });
});

it('comes in through a door to a study', async () => {
  mockParams = { door: 'cave' };
  mockUser = { ...mockUser, selectedTheme: 'rest' };
  draw();
  await press('Skip for now');
  await press('Write my series');
  expect(mockKept.mock.calls[0][0]).toMatchObject({ theme: undefined, type: 'character_study', subject: 'Elijah' });
});

it('needs no answer at all', async () => {
  draw();
  await press('Just guide me');
  await press('Skip for now');
  expect(heading()).toBe('How far shall we walk?');
  expect(mockAsk).not.toHaveBeenCalled();
  await press('Write my series');
  expect(mockKept.mock.calls[0][0]).toMatchObject({ theme: undefined, situation: '' });
});

it('takes a word when the light is carried to it', async () => {
  draw();
  const page = pathPage(750, 1334, 34 + 184);
  const spot = wordSpots(page, 6, 34 + 128)[2];
  act(() => mockPan.onStart({ x: spot.light.x, y: spot.light.y + 30 - page.horizon }));
  expect(labelled('Walk toward courage').length).toBeGreaterThan(0);
  // Its land comes only once the light has stayed.
  expect(mockPlayed).not.toContain('land');
  await pass(220);
  expect(mockPlayed).toContain('land');
});

it('asks one question back once their words are in the light, and sends its answer', async () => {
  mockAsk.mockResolvedValue({ questions: [question, { ...question, question: 'Another?' }] });
  draw();
  await press('Just guide me');
  write('A new job');
  await press('Continue');
  await pass(10);
  expect(heading()).toBe('What would it cost?');
  await press('Being needed');
  await press('Continue');
  await press('Write my series');
  expect(mockKept.mock.calls[0][0]).toMatchObject({ answered: { question: 'What would it cost?', answer: 'Being needed' } });
});

it('keeps an answer through a look back at what they wrote, and offers help beside it', async () => {
  mockAsk.mockResolvedValue({ questions: [question] });
  draw();
  await press('Just guide me');
  write('A new job');
  await press('Continue');
  await pass(10);
  await press('Being needed');
  expect(tree.root.findByType('CrisisHelp' as never).props.words).toBe('');
  act(() => { tree.root.findByType('VoiceInputBar' as never).props.onChangeText('My place'); });
  expect(tree.root.findByType('CrisisHelp' as never).props.words).toBe('My place');
  expect(tree.root.findByType('VoiceInputBar' as never).props.keepsHeard).toBe(true);
  await press('Continue');
  const back = async () => { act(() => { pressBack(); }); act(() => { pressBack(); }); expect(heading()).toBe('What’s going on?'); };
  await back();
  await press('Continue');
  expect(heading()).toBe('What would it cost?');
  expect(mockAsk).toHaveBeenCalledTimes(1);
  await press('Continue');
  // Written anew, and no other question comes.
  await back();
  write('A new job, far away');
  mockAsk.mockResolvedValue(null);
  await press('Continue');
  await pass(5200);
  expect(mockAsk).toHaveBeenCalledTimes(2);
  expect(heading()).toBe('What would it cost?');
  // Looked at once more and left as it is.
  await press('Continue');
  await back();
  await press('Continue');
  expect(mockAsk).toHaveBeenCalledTimes(2);
  await press('Continue');
  await press('Write my series');
  expect(mockKept.mock.calls[0][0]).toMatchObject({ situation: 'A new job, far away', answered: { question: 'What would it cost?', answer: 'My place' } });
});

it('goes nowhere when the account changes while the answers are being kept', async () => {
  draw();
  await press('Just guide me');
  await press('Skip for now');
  mockKept.mockImplementationOnce(async () => { mockCurrent = false; return true; });
  await press('Write my series');
  expect(mockRouter.replace).not.toHaveBeenCalled();
});

it('does not wait for a question that is slow, or show it late', async () => {
  let answer!: (value: unknown) => void;
  mockAsk.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
  draw();
  await press('Just guide me');
  write('A new job');
  await press('Continue');
  await pass(5200);
  expect(heading()).toBe('How far shall we walk?');
  await act(async () => { answer({ questions: [question] }); });
  await pass(5000);
  expect(heading()).toBe('How far shall we walk?');
});

it('steps back one page at a time, also with the phone’s own Back, and leaves for Today', async () => {
  draw();
  await press('Just guide me');
  await press('Skip for now');
  act(() => { pressBack(); });
  expect(heading()).toBe('What’s going on?');
  act(() => { pressBack(); });
  expect(heading()).toBe('Where shall we walk?');
  expect(mockForget).not.toHaveBeenCalled();
  act(() => { pressBack(); });
  expect(mockForget).toHaveBeenCalledTimes(1);
  expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)/(today)');
});

it('does not go on after a step back while their words are going into the light', async () => {
  draw();
  await press('Just guide me');
  write('A new job');
  await press('Continue');
  act(() => { pressBack(); });
  await pass(9000);
  expect(heading()).toBe('What’s going on?');
  expect(tree.root.findByType(TextInput).props.value).toBe('A new job');
});

it('asks for the series once, and gives the page back when the answers could not be kept', async () => {
  draw();
  await press('Just guide me');
  await press('Skip for now');
  mockKept.mockResolvedValueOnce(false);
  await press('Write my series');
  expect(mockRouter.replace).not.toHaveBeenCalled();
  const button = labelled('Write my series')[0].props.onPress;
  await act(async () => { button(); button(); });
  expect(mockRouter.replace).toHaveBeenCalledTimes(1);
});

it('opens on the answers just given when they are to be changed', async () => {
  mockParams = { again: '1' };
  mockUser = { ...mockUser, selectedTheme: 'joy', currentSituation: 'A new job', devotionalLength: 14 };
  draw();
  await press('Walk toward joy');
  expect(tree.root.findByType(TextInput).props.value).toBe('A new job');
});

it('keeps the word of an idea from Today, and names a study that came with a word', async () => {
  mockParams = { again: '1' };
  mockUser = { ...mockUser, selectedTheme: 'joy', selectedType: 'personal' };
  draw();
  await press('Walk toward joy');
  await press('Skip for now');
  await press('Write my series');
  expect(mockKept.mock.calls[0][0]).toMatchObject({ theme: 'joy', type: undefined });
  act(() => tree.unmount());
  mockUser = { ...mockUser, selectedType: 'book_study', selectedStudySubject: 'Ruth' };
  draw();
  await press('Study Ruth');
  await press('Skip for now');
  await press('Write my series');
  expect(mockKept.mock.calls[1][0]).toMatchObject({ theme: undefined, type: 'book_study', subject: 'Ruth' });
});

it('keeps a long series long when only its answers are changed, and asks for it anew otherwise', async () => {
  mockUser = { ...mockUser, devotionalLength: 30 };
  for (const [again, chapters, days] of [[true, false, 30], [true, true, 28], [false, false, 14]] as const) {
    mockParams = again ? { again: '1' } : {};
    mockChapters = chapters;
    mockKept.mockClear();
    draw();
    await press('Just guide me');
    await press('Skip for now');
    await press('Write my series');
    expect(mockKept.mock.calls[0][0]).toMatchObject({ days });
    act(() => tree.unmount());
  }
  draw();
});

it('says which study was chosen, and lets it go again', async () => {
  const study = async () => {
    await press('Study the Bible');
    await act(async () => { tree.root.findByType('StudySheet' as never).props.onChoose({ type: 'book_study', subject: 'Ruth' }); });
    act(() => { pressBack(); });
  };
  draw();
  await study();
  await press('Study Ruth');
  await press('Skip for now');
  await press('Write my series');
  expect(mockKept.mock.calls[0][0]).toMatchObject({ type: 'book_study', subject: 'Ruth' });
  act(() => tree.unmount());
  draw();
  await study();
  await press('Just guide me');
  await press('Skip for now');
  await press('Write my series');
  expect(mockKept.mock.calls[1][0]).toMatchObject({ type: undefined, subject: undefined });
});

it('writes nothing for an account that has gone', async () => {
  draw();
  await press('Just guide me');
  mockSetDraft.mockClear();
  mockCurrent = false;
  await press('Skip for now');
  expect(heading()).toBe('What’s going on?');
  expect(mockSetDraft).not.toHaveBeenCalled();
  act(() => { pressBack(); });
  act(() => { pressBack(); });
  expect(mockForget).not.toHaveBeenCalled();
});

it('opens the life question on a word just picked on the feelings page', async () => {
  mockParams = { feeling: 'weary' };
  draw();
  await press('Just guide me');
  expect(tree.root.findByType(TextInput).props.value).toMatch(/weary/i);
});
