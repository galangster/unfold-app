import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { JournalLockRow } from '../JournalLockRow';
import { setJournalLock, useJournalLock } from '@/lib/journal-lock';

let mockKind: string | null = 'Face ID';
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: {} }) }));
jest.mock('@/components/ui/Toggle', () => ({ Toggle: 'Toggle' }));
jest.mock('../SettingsRow', () => ({ SettingsIcon: 'SettingsIcon' }));
jest.mock('@/hooks/useUnlocksWith', () => ({ useUnlocksWith: () => mockKind }));
jest.mock('@/lib/journal-lock', () => ({ ...jest.requireActual('@/lib/journal-lock'), setJournalLock: jest.fn(async () => false) }));

describe('JournalLockRow', () => {
  let tree: any;
  const toggle = () => tree.root.findByProps({ testID: 'journal-lock' }).props;
  const words = () => JSON.stringify(tree.toJSON());
  beforeEach(() => useJournalLock.setState({ enabled: false, opened: false }));
  afterEach(() => act(() => tree.unmount()));

  it('says what it asks for, and stays off until the phone knows the reader', async () => {
    mockKind = 'Face ID';
    act(() => { tree = renderer.create(<JournalLockRow />); });
    expect(words()).toContain('Locks when you leave the app, and asks for Face ID to open it again.');
    expect(words()).toContain('the companion can’t look in your entries, prayers or notebook, only at highlights and Bible notes');
    await act(async () => { toggle().onValueChange(true); });
    expect(setJournalLock).toHaveBeenCalledWith(true);
    expect(toggle().value).toBe(false);
    act(() => useJournalLock.setState({ enabled: true, opened: true }));
    expect(toggle().value).toBe(true);
  });

  it('is out of reach without a passcode, unless it is on already', () => {
    mockKind = 'nothing';
    act(() => { tree = renderer.create(<JournalLockRow />); });
    expect(toggle().disabled).toBe(true);
    expect(words()).toContain('Set a passcode on this phone first');
    act(() => useJournalLock.setState({ enabled: true }));
    expect(toggle().disabled).toBe(false);
  });
});
