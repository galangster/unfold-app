/** The way into the year from Today. */
import renderer, { act } from 'react-test-renderer';
import { useYearChoice, YEAR_CHOICE_DEFAULTS, type YearChoice } from '@/lib/church-year-choice';
import { YearRow } from '../YearRow';

const mockPush = jest.fn();
let mockNow = new Date(2026, 11, 25, 19);
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: {} }) }));
jest.mock('@/lib/haptics');
jest.mock('@/hooks/useCalendarNow', () => ({ useCalendarNow: () => mockNow }));
jest.mock('@/components/ui/GlassSurface', () => ({ GlassSurface: require('react-native').View }));
jest.mock('@/components/ui/PressFade', () => ({ PressFade: require('react-native').TouchableOpacity }));
jest.mock('@/lib/mmkv-storage', () => ({ mmkvStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } }));

const draw = (choice: Partial<YearChoice>, now = new Date(2026, 11, 25, 19)) => {
  mockNow = now;
  act(() => { useYearChoice.setState({ ...YEAR_CHOICE_DEFAULTS, ...choice }); });
  let row!: renderer.ReactTestRenderer;
  act(() => { row = renderer.create(<YearRow />); });
  return row;
};

it('names the day and opens the year', () => {
  const row = draw({});
  expect(JSON.stringify(row.toJSON())).toContain('Christmas Day');
  act(() => { row.root.findAll((node) => node.props.testID === 'today-year' && node.props.onPress)[0].props.onPress(); });
  expect(mockPush).toHaveBeenCalledWith('/year');
});

it('is only the way in on a day that is nothing by itself', () => {
  const words = JSON.stringify(draw({ keep: 'two' }, new Date(2026, 11, 28)).toJSON());
  expect(words).toContain('The year, from here');
  expect(words).not.toContain('Christmas');
});

it('leaves Today when nothing is kept', () => {
  expect(draw({ keep: 'none' }).toJSON()).toBeNull();
});
