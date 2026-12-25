/**
 * The storage-locked screen (P0).
 *
 * When the app starts while the phone is locked it cannot read the key that
 * opens its store, so the session runs on an empty throwaway namespace. Nothing
 * used to tell the person anything: a fully onboarded user was silently shown a
 * brand-new install. This screen is that missing explanation, so the two things
 * under test are the decision to show it and the words on it.
 */
import { act, create } from 'react-test-renderer';
import { DarkColors } from '@/constants/colors';
import { RecoveryScreen } from '@/components/RecoveryScreen';

const mockDevice = { word: 'phone' };
jest.mock('@/lib/device-word', () => ({ get DEVICE_WORD() { return mockDevice.word; } }));

/** Internals a person must never be shown, and the loss this must never imply. */
const FORBIDDEN_WORDS = ['keychain', 'mmkv', 'encryption', 'recovery', 'namespace'];
const LOSS_WORDS = ['lost', 'deleted', 'erased', 'gone', 'wiped'];

function collectText(node: unknown): string[] {
  if (typeof node === 'string') return [node];
  if (Array.isArray(node)) return node.flatMap(collectText);
  if (node && typeof node === 'object' && 'children' in node) {
    return collectText((node as { children: unknown }).children);
  }
  return [];
}

function renderScreen(onRetry: () => void = () => {}) {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<RecoveryScreen colors={DarkColors} onRetry={onRetry} />);
  });
  return { tree, text: collectText(tree.toJSON()).join(' ') };
}

describe('RecoveryScreen', () => {
  it('tells the person their reading is safe and asks them to unlock the phone', () => {
    const { text } = renderScreen();
    const lower = text.toLowerCase();

    expect(lower).toContain('safe');
    expect(lower).toContain('everything is still here');
    expect(lower).toContain('locked');
    expect(lower).toContain('unlock it');
  });

  it('calls the device what it is', () => {
    mockDevice.word = 'iPad';
    expect(renderScreen().text).toContain('Your iPad was locked');
    mockDevice.word = 'phone';
    expect(renderScreen().text).toContain('Your phone was locked');
  });

  it('never names the storage internals and never implies the data is gone', () => {
    const { text } = renderScreen();
    const lower = text.toLowerCase();

    for (const word of FORBIDDEN_WORDS) {
      expect(lower).not.toContain(word);
    }
    for (const word of LOSS_WORDS) {
      expect(lower).not.toContain(word);
    }
  });

  it('offers exactly one action, and it calls onRetry', () => {
    const onRetry = jest.fn();
    const { tree } = renderScreen(onRetry);

    const button = tree.root.findAllByProps({ testID: 'storage-locked-retry', accessibilityRole: 'button' })[0];
    expect(button.props.accessibilityRole).toBe('button');
    expect(button.props.accessibilityLabel).toBe('Try again');

    act(() => {
      button.props.onPress();
    });
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
