import React from 'react';
import { Alert, AppState, Keyboard, StyleSheet } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { currentDialog, showDialog } from '@/lib/dialog';
import { Button } from '../Button';
import { DialogHost } from '../DialogHost';

let mockStill = true;
/** The ends of the fades that are under way. */
const mockLeaving: (() => void)[] = [];

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  const curve = () => (value: number) => value;
  return {
    __esModule: true,
    default: { View },
    Easing: { bezier: curve, in: curve, inOut: curve, out: curve },
    cancelAnimation: () => {},
    runOnJS: (fn: (...args: unknown[]) => unknown) => fn,
    useAnimatedStyle: (style: () => object) => style(),
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => ({ value }),
    withTiming: (value: unknown, _how: unknown, done?: () => void) => {
      if (done) mockLeaving.push(done);
      return value;
    },
  };
});
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockStill }) }));
jest.mock('react-native-screens', () => ({ FullWindowOverlay: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }) }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/constants/colors').DarkColors, isDark: true }),
  AlwaysDarkTheme: ({ children }: { children: React.ReactNode }) => children,
}));

let tree: renderer.ReactTestRenderer | null = null;
const host = () => act(() => { tree = renderer.create(<DialogHost />); });
const ask = (...question: Parameters<typeof showDialog>) => act(() => showDialog(...question));
const buttons = () => tree!.root.findAllByType(Button);
const press = (label: string) => act(() => buttons().find((button) => button.props.label === label)!.props.onPress());
const escape = () => {
  const card = tree!.root.findAll((node) => node.props.accessibilityViewIsModal === true)[0];
  act(() => card.props.onAccessibilityEscape?.());
};

describe('showDialog', () => {
  let alert: jest.SpyInstance;
  beforeEach(() => { alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {}); });
  afterEach(() => {
    act(() => tree?.unmount());
    tree = null;
    mockStill = true;
    mockLeaving.length = 0;
    alert.mockRestore();
  });

  it('asks through the phone when nothing can draw it, with the same words', () => {
    showDialog('That didn’t work', 'Try again.');
    expect(alert).toHaveBeenCalledWith('That didn’t work', 'Try again.');
    expect(currentDialog()).toBeNull();
  });

  it('answers the finger itself, and firmer when something is destroyed', () => {
    host();
    ask('Delete this?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive' }]);
    expect(Object.fromEntries(buttons().map(({ props }) => [props.label, props.haptic]))).toEqual({ Cancel: 'light', Delete: 'medium' });
  });

  it('draws it once the app is up, and puts the keyboard away', () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    host();
    ask('That didn’t work', 'Try again.');
    expect(alert).not.toHaveBeenCalled();
    expect(dismiss).toHaveBeenCalled();
    expect(buttons().map((button) => button.props.label)).toEqual(['OK']);
    press('OK');
    expect(currentDialog()).toBeNull();
  });

  it('puts the way forward first and Cancel last, and says which one deletes', () => {
    host();
    ask('Delete this series?', undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive' }]);
    expect(buttons().map(({ props }) => [props.label, props.variant])).toEqual([['Delete', 'destructive'], ['Cancel', 'ghost']]);
  });

  it('has one main action, however many ways forward there are', () => {
    host();
    ask('Save your changes?', undefined, [{ text: 'Discard', style: 'destructive' }, { text: 'Keep both' }, { text: 'Save', isPreferred: true }, { text: 'Cancel', style: 'cancel' }]);
    expect(buttons().filter(({ props }) => props.variant === 'primary').map(({ props }) => props.label)).toEqual(['Save']);
  });

  it('takes one answer, also from a double tap', () => {
    const onPress = jest.fn();
    host();
    ask('Send it?', undefined, [{ text: 'Send', onPress }]);
    const send = buttons()[0].props.onPress;
    act(() => { send(); send(); });
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('keeps its one answer while it fades, and then asks the next', () => {
    const onPress = jest.fn();
    mockStill = false;
    host();
    ask('Erase everything?', undefined, [{ text: 'Erase', onPress }]);
    ask('Second');
    press('Erase');
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(currentDialog()?.title).toBe('Erase everything?');
    // The answer led to a page with another look while it was still leaving.
    act(() => tree!.update(<DialogHost dark />));
    press('Erase');
    expect(onPress).toHaveBeenCalledTimes(1);
    act(() => mockLeaving[0]());
    expect(currentDialog()?.title).toBe('Second');
  });

  it('does not hand an answered question to the phone', () => {
    mockStill = false;
    host();
    ask('Erase everything?', undefined, [{ text: 'Erase' }]);
    ask('Second');
    press('Erase');
    act(() => tree!.unmount());
    tree = null;
    expect(alert.mock.calls.map(([title]) => title)).toEqual(['Second']);
  });

  it('stays out of the app switcher, also when it opens there', () => {
    const active = AppState.currentState;
    AppState.currentState = 'inactive';
    host();
    ask('Go back to this series?');
    const hidden = tree!.root.findAll((node) => typeof node.type === 'string' && StyleSheet.flatten(node.props.style)?.opacity === 0);
    AppState.currentState = active;
    expect(hidden).not.toHaveLength(0);
  });

  it('keeps a second question until the first is answered', () => {
    host();
    ask('First');
    ask('Second');
    expect(currentDialog()?.title).toBe('First');
    press('OK');
    expect(currentDialog()?.title).toBe('Second');
    press('OK');
  });

  it('can be asked again from its own answer', () => {
    host();
    ask('Delete it?', undefined, [{ text: 'Delete', style: 'destructive', onPress: () => showDialog('That didn’t finish') }]);
    press('Delete');
    expect(currentDialog()?.title).toBe('That didn’t finish');
    press('OK');
  });

  it('reads the VoiceOver escape as Cancel, and as onDismiss where that is given', () => {
    const cancel = jest.fn();
    const onDismiss = jest.fn();
    host();
    ask('Send it?', undefined, [{ text: 'Cancel', style: 'cancel', onPress: cancel }, { text: 'Send' }]);
    escape();
    expect(cancel).toHaveBeenCalledTimes(1);
    ask('Send it?', undefined, [{ text: 'Cancel', style: 'cancel', onPress: cancel }, { text: 'Send' }], { cancelable: true, onDismiss });
    escape();
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(currentDialog()).toBeNull();
  });

  it('stays when none of its answers is a way out', () => {
    host();
    ask('Which one?', undefined, [{ text: 'This' }, { text: 'That' }]);
    escape();
    expect(currentDialog()?.title).toBe('Which one?');
    press('This');
  });

  it('hands an open question to the phone if the app can no longer draw it', () => {
    host();
    ask('Delete this series?', 'It can’t be undone.');
    act(() => tree!.unmount());
    tree = null;
    expect(alert).toHaveBeenCalledWith('Delete this series?', 'It can’t be undone.', expect.any(Array), undefined);
    expect(currentDialog()).toBeNull();
  });
});
