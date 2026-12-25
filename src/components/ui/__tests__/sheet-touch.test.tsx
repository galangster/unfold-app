import renderer, { act } from 'react-test-renderer';
import { BookOpenIcon } from '@/components/icons';
import { Touch } from '@/lib/haptics';
import { ActionSheet } from '../ActionSheet';
import { Sheet } from '../Sheet';

jest.mock('@/lib/haptics');
jest.mock('@/constants/animations', () => ({ Duration: { fast: 150 } }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors, isDark: true }) }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: false }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('react-native-gesture-handler', () => ({ GestureDetector: () => null }));
jest.mock('../SheetHandle', () => ({ SheetHandle: () => null }));
const mockSheet: { leave: () => void; away: () => void } = { leave: () => undefined, away: () => undefined };
jest.mock('../SheetFrame', () => ({ SheetFrame: ({ children, onDismiss }: { children: unknown; onDismiss: () => void }) => { mockSheet.leave = onDismiss; return children; } }));
jest.mock('../useSheetMotion', () => ({ useSheetMotion: () => ({ slideOut: jest.fn() }), useSheetDrag: (_: unknown, away: () => void) => { mockSheet.away = away; } }));
jest.mock('../PressFade', () => ({ PressFade: 'PressFade' }));

const felt = () => Object.entries(Touch).flatMap(([name, touch]) => jest.mocked(touch).mock.calls.map(() => name));
beforeEach(() => jest.clearAllMocks());

it('gives a choice one touch, though the sheet closes with it', () => {
  let tree: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<ActionSheet visible onClose={jest.fn()} title="More" actions={[{ id: 'share', Icon: BookOpenIcon, title: 'Share', onPress: jest.fn() }]} />); });
  act(() => tree.root.findByProps({ testID: 'action-share' }).findByType('PressFade' as never).props.onPress());
  expect(felt()).toEqual(['tap']);
  // What comes after that is part of the same moment.
  act(() => mockSheet.leave());
  expect(felt()).toEqual(['tap']);
});

it.each(['leave', 'away'] as const)('taps once when it is closed from outside: %s', (how) => {
  act(() => { renderer.create(<Sheet visible onClose={jest.fn()}>{null}</Sheet>); });
  act(() => { mockSheet[how](); mockSheet[how](); });
  expect(felt()).toEqual(['tap']);
});
