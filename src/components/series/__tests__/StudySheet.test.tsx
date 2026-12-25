import type React from 'react';
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';

let mockClose: () => void;
jest.mock('@/components/ui/Sheet', () => ({
  Sheet: ({ children, footer, onClose }: { children: React.ReactNode; footer: (dismiss: () => void) => React.ReactNode; onClose: () => void }) => {
    mockClose = onClose;
    return <>{children}{footer(onClose)}</>;
  },
}));
jest.mock('@/components/onboarding/StudyBookList', () => ({ StudyBookList: 'StudyBookList' }));
jest.mock('@/components/ui/OptionCard', () => ({ OptionCard: 'OptionCard' }));
jest.mock('@/components/ui/Button', () => ({ Button: 'Button' }));
jest.mock('@/lib/haptics', () => ({ Touch: new Proxy({}, { get: () => () => undefined }) }));
jest.mock('@/lib/new-series', () => ({ NEEDS_SUBJECT: ['book_study', 'character_study'] }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors }) }));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { DEVOTIONAL_TYPES } from '@/constants/devotional-types';
import { StudySheet } from '../StudySheet';
/* eslint-enable import/first */

const onClose = jest.fn();
const onChoose = jest.fn();
let tree: ReactTestRenderer;
beforeEach(() => {
  jest.clearAllMocks();
  act(() => { tree = renderer.create(<StudySheet visible onClose={onClose} onChoose={onChoose} />); });
});
afterEach(() => act(() => tree.unmount()));
const press = (label: string) => act(() => { tree.root.findByProps({ label }).props.onPress(); });
const name = (id: string) => DEVOTIONAL_TYPES.find((type) => type.id === id)!.name;

it('asks which book before it goes on', () => {
  press(name('book_study'));
  press('Continue');
  expect(onChoose).not.toHaveBeenCalled();
  act(() => { tree.root.findByType('StudyBookList' as never).props.onSelect('Ruth'); });
  press('Continue');
  expect(onChoose).toHaveBeenCalledWith({ type: 'book_study', subject: 'Ruth' });
  expect(onClose).not.toHaveBeenCalled();
});

it('goes on at once with a study that is about no one book', () => {
  press(name('psalm_journey'));
  press('Continue');
  expect(onChoose).toHaveBeenCalledWith({ type: 'psalm_journey', subject: undefined });
});

it('chooses nothing when it is only closed', () => {
  press(name('psalm_journey'));
  act(() => mockClose());
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(onChoose).not.toHaveBeenCalled();
});
