import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

const mockUpdateUser = jest.fn();
const mockSetCompanionName = jest.fn();
let mockUser: { companionName: string } | null = { companionName: 'Grace' };
jest.mock('@/lib/store', () => {
  const state = () => ({ user: mockUser, companionName: mockUser?.companionName ?? null, updateUser: mockUpdateUser, setCompanionName: mockSetCompanionName });
  return { useUnfoldStore: Object.assign((pick: (state: unknown) => unknown) => pick(state()), { getState: state }) };
});
jest.mock('@/components/ui/Input', () => ({ Input: jest.requireActual('react-native').TextInput }));

import { CompanionNameField } from '../CompanionNameField';

beforeEach(() => { jest.clearAllMocks(); mockUser = { companionName: 'Grace' }; });
const field = () => screen.getByTestId('companion-name-field');

it('starts with the saved name, and suggests Companion', () => {
  render(<CompanionNameField onDone={jest.fn()} />);
  expect(field().props.value).toBe('Grace');
  expect(field().props.placeholder).toBe('Companion');
});

it('saves with Done, once', () => {
  const onDone = jest.fn();
  render(<CompanionNameField onDone={onDone} />);
  fireEvent.changeText(field(), '  Selah ');
  fireEvent(field(), 'submitEditing');
  fireEvent(field(), 'blur');
  screen.unmount();
  expect(onDone).toHaveBeenCalledTimes(1);
  expect(mockUpdateUser.mock.calls).toEqual([[{ companionName: 'Selah' }]]);
  expect(mockSetCompanionName.mock.calls).toEqual([['Selah']]);
});

it('saves when the reader leaves without Done', () => {
  render(<CompanionNameField onDone={jest.fn()} />);
  fireEvent.changeText(field(), 'Selah');
  screen.unmount();
  expect(mockUpdateUser).toHaveBeenCalledWith({ companionName: 'Selah' });
});

it('writes nothing when nothing was typed', () => {
  render(<CompanionNameField onDone={jest.fn()} />);
  screen.unmount();
  expect(mockUpdateUser).not.toHaveBeenCalled();
});

it('saves no name when the field is cleared', () => {
  render(<CompanionNameField onDone={jest.fn()} />);
  fireEvent.changeText(field(), '  ');
  fireEvent(field(), 'blur');
  expect(mockUpdateUser).toHaveBeenCalledWith({ companionName: '' });
  expect(mockSetCompanionName).toHaveBeenCalledWith(null);
});

it('does not bring a typed name back after everything is erased', () => {
  render(<CompanionNameField onDone={jest.fn()} />);
  fireEvent.changeText(field(), 'Selah');
  mockUser = null;
  screen.unmount();
  expect(mockUpdateUser).not.toHaveBeenCalled();
  expect(mockSetCompanionName).not.toHaveBeenCalled();
});
