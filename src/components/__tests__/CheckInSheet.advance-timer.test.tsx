/**
 * Greptile A10 regression: the 300ms auto-advance timers were never retained,
 * so a close/reopen inside that window advanced the freshly reset sheet.
 * Also: an answer the caller could not save plays no success haptic and shows
 * no celebration. The sheet stays open with the words the reader wrote, and
 * offers to copy them.
 */
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AccessibilityInfo, Alert, TextInput, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { CheckInSheet } from '../CheckInSheet';
import { CHECKIN_CELEBRATION_MESSAGES } from '@/constants/check-in-messages';

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));
jest.mock('@/components/icons', () => new Proxy({}, {
  get: (_target, name) => (name === '__esModule' ? true : () => null),
}));
jest.mock('@/components/VoiceInputBar', () => ({ VoiceInputBar: () => null }));
jest.mock('@/components/ui', () => ({ alpha: (c: string) => c }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ isDark: true, colors: new Proxy({}, { get: () => '#888888' }) }),
}));
jest.mock('react-native-gesture-handler', () => {
  const { View } = require('react-native');
  const pan: Record<string, unknown> = {};
  for (const method of ['onStart', 'onUpdate', 'onEnd', 'activeOffsetY', 'failOffsetX']) pan[method] = () => pan;
  return {
    Gesture: { Pan: () => pan },
    GestureDetector: ({ children }: { children: React.ReactNode }) => children,
    GestureHandlerRootView: View,
  };
});

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chainable = () => {
    const anim: Record<string, unknown> = {};
    for (const method of ['duration', 'delay', 'easing', 'springify', 'damping', 'build']) anim[method] = () => anim;
    return anim;
  };
  return {
    __esModule: true,
    default: { View },
    FadeIn: chainable(),
    SlideInDown: chainable(),
    SlideOutDown: chainable(),
    Easing: { bezier: () => (value: number) => value, out: () => 'out', in: () => 'in', inOut: () => 'inOut', cubic: 'cubic' },
    useAnimatedStyle: (factory: () => unknown) => factory(),
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => ({ value }),
    withTiming: (v: unknown) => v,
    withDelay: (_d: number, a: unknown) => a,
    interpolate: (v: number) => v,
  };
});

function collectText(node: any): string[] {
  if (typeof node === 'string') return [node];
  if (Array.isArray(node)) return node.flatMap(collectText);
  if (!node || typeof node !== 'object') return [];
  return collectText(node.children ?? []);
}

const props = {
  onClose: jest.fn(),
  onComplete: jest.fn(),
  question: 'What are you carrying today?',
};

function buttons(tree: renderer.ReactTestRenderer, label: string) {
  return tree.root.findAll((node) => node.type === TouchableOpacity && node.props.accessibilityLabel === label);
}

// Presses a button, then lets the sheet advance. A chip waits 300ms before
// the step's own 300ms advance; step each timer separately.
async function press(tree: renderer.ReactTestRenderer, label: string) {
  await act(async () => {
    buttons(tree, label)[0].props.onPress();
  });
  for (let tick = 0; tick < 2; tick += 1) {
    await act(async () => {
      jest.advanceTimersByTime(400);
    });
  }
}

async function open(sheetProps: Partial<React.ComponentProps<typeof CheckInSheet>> = {}) {
  let tree: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<CheckInSheet {...props} {...sheetProps} visible />);
  });
  return tree!;
}

// Picks a mood and a suggestion, then skips the note, which completes the check-in.
async function tapThroughCheckIn(tree: renderer.ReactTestRenderer) {
  for (const label of ['Struggling', 'Work stress', 'Skip this step']) {
    await press(tree, label);
  }
}

const shownText = (tree: renderer.ReactTestRenderer) => collectText(tree.toJSON()).join(' ');

/** The celebration shows one of its messages at random. */
const celebrates = (text: string) => CHECKIN_CELEBRATION_MESSAGES.some((message) => text.includes(message));

describe('CheckInSheet auto-advance timer (Greptile A10)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('stays on the mood step when the sheet is closed and reopened inside the advance window', async () => {
    const tree = await open();
    await act(async () => {
      buttons(tree, 'Struggling')[0].props.onPress();
    });
    await act(async () => {
      tree.update(<CheckInSheet {...props} visible={false} />);
    });
    await act(async () => {
      tree.update(<CheckInSheet {...props} visible />);
    });
    await act(async () => {
      jest.advanceTimersByTime(400);
    });

    const text = shownText(tree);
    expect(text).toContain('How are you?');
    expect(text).not.toContain(props.question);
  });

});

describe('CheckInSheet completion', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    (Haptics.notificationAsync as jest.Mock).mockClear();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  async function completeCheckIn(onComplete: () => boolean | void) {
    const tree = await open({ onComplete });
    await tapThroughCheckIn(tree);
    return shownText(tree);
  }

  it('plays no success haptic and shows no celebration when the answer is not saved', async () => {
    const onComplete = jest.fn(() => false);
    const text = await completeCheckIn(onComplete);

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
    expect(celebrates(text)).toBe(false);
  });

  it('celebrates a saved answer', async () => {
    const text = await completeCheckIn(() => true);

    expect(Haptics.notificationAsync).toHaveBeenCalledWith('success');
    expect(celebrates(text)).toBe(true);
  });
});

describe('CheckInSheet answer that was not saved', () => {
  const ANSWER = 'The talk with my brother';
  const NOTE = 'Lord, help me listen first.';
  const REASON = 'Its reading was removed.';
  const HINT = 'Copy your words to keep them.';
  let tree: renderer.ReactTestRenderer;
  let onClose: jest.Mock;
  let announce: jest.SpyInstance;
  let alert: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    (Haptics.notificationAsync as jest.Mock).mockClear();
    (Clipboard.setStringAsync as jest.Mock).mockClear();
    onClose = jest.fn();
    announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  });
  afterEach(() => {
    act(() => tree.unmount());
    announce.mockRestore();
    alert.mockRestore();
    jest.useRealTimers();
  });

  // The question the sheet asks before it drops words that are not copied.
  const CLOSE_QUESTION = ['Close without your words?', 'They are not saved. Copy them first to keep them.'];
  async function answerCloseQuestion(answer: 'Go back' | 'Close') {
    const buttons = alert.mock.calls[alert.mock.calls.length - 1][2] as { text: string; onPress?: () => void }[];
    await act(async () => {
      buttons.find((button) => button.text === answer)!.onPress?.();
    });
  }

  async function write(words: string) {
    await act(async () => {
      tree.root.findByType(TextInput).props.onChangeText(words);
    });
  }

  // Answers in the reader's own words and writes a note.
  async function writeAnswerAndNote(answer = ANSWER) {
    await press(tree, 'Struggling');
    await press(tree, 'Type my own answer');
    await write(answer);
    await press(tree, 'Submit answer');
    await write(NOTE);
    await press(tree, 'Submit note');
  }

  // The same, submitted to a caller that refuses.
  async function submitWrittenAnswer() {
    const onComplete = jest.fn(() => false);
    tree = await open({ onClose, onComplete });
    await writeAnswerAndNote();
    return onComplete;
  }

  const backdrop = () => tree.root.findAll((node) => node.type === TouchableOpacity && node.props.testID === 'check-in-backdrop')[0];

  it('stays open with the message and the words the reader wrote', async () => {
    const onComplete = await submitWrittenAnswer();

    expect(onComplete).toHaveBeenCalledWith(expect.objectContaining({ chipAnswer: ANSWER, freeText: NOTE }));
    const text = shownText(tree);
    expect(text).toContain('Not saved');
    expect(text).toContain(`${REASON} ${HINT}`);
    expect(text).toContain(ANSWER);
    expect(text).toContain(NOTE);
    // The mood is not something the reader wrote.
    expect(text).not.toContain('Struggling');
    expect(onClose).not.toHaveBeenCalled();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
    expect(celebrates(text)).toBe(false);
    // The steps are over: nothing can be submitted a second time.
    expect(buttons(tree, 'Submit note')).toHaveLength(0);
    expect(buttons(tree, 'Back')).toHaveLength(0);
  });

  it('keeps its label out of the way of a touch, which is placed from the edge of the button', async () => {
    await submitWrittenAnswer();

    let label = buttons(tree, 'Copy my words')[0].findAll((node) => node.props.children === 'Copy my words')[0];
    const wrappers: unknown[] = [];
    while (label.type !== TouchableOpacity) {
      wrappers.push(label.props.pointerEvents);
      label = label.parent!;
    }
    expect(wrappers).toContain('none');
  });

  it('copies the words the reader wrote and stays open', async () => {
    await submitWrittenAnswer();

    await press(tree, 'Copy my words');

    expect(Clipboard.setStringAsync).toHaveBeenCalledTimes(1);
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(`${ANSWER}\n\n${NOTE}`);
    expect(buttons(tree, 'Copied')).toHaveLength(1);
    expect(shownText(tree)).toContain(NOTE);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not say Copied when the clipboard refuses the words', async () => {
    (Clipboard.setStringAsync as jest.Mock).mockResolvedValueOnce(false);
    await submitWrittenAnswer();

    await press(tree, 'Copy my words');

    expect(buttons(tree, 'Copied')).toHaveLength(0);
    expect(buttons(tree, 'Copy my words')).toHaveLength(1);
    expect(shownText(tree)).toContain(NOTE);
  });

  it.each(['Close', 'Close check-in'])('asks before %s drops words that are not copied', async (label) => {
    await submitWrittenAnswer();

    await press(tree, label);

    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith(...CLOSE_QUESTION, [
      expect.objectContaining({ text: 'Go back', style: 'cancel' }),
      expect.objectContaining({ text: 'Close', style: 'destructive' }),
    ]);
    expect(JSON.stringify(alert.mock.calls)).not.toContain(NOTE);
    expect(onClose).not.toHaveBeenCalled();

    await answerCloseQuestion('Go back');
    expect(onClose).not.toHaveBeenCalled();
    expect(shownText(tree)).toContain(NOTE);

    await press(tree, label);
    await answerCloseQuestion('Close');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('asks before the Android back button or the screen reader escape drops the words', async () => {
    await submitWrittenAnswer();
    const modal = tree.root.findAll((node) => typeof node.props.onRequestClose === 'function')[0];
    const sheet = tree.root.findAll((node) => typeof node.props.onAccessibilityEscape === 'function')[0];

    await act(async () => {
      modal.props.onRequestClose();
    });
    await act(async () => {
      sheet.props.onAccessibilityEscape();
    });

    expect(alert).toHaveBeenCalledTimes(2);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes with no question after a copy', async () => {
    await submitWrittenAnswer();
    await press(tree, 'Copy my words');

    await press(tree, 'Close');

    expect(alert).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('still asks after a copy that the clipboard refused', async () => {
    (Clipboard.setStringAsync as jest.Mock).mockResolvedValueOnce(false);
    await submitWrittenAnswer();
    await press(tree, 'Copy my words');

    await press(tree, 'Close');

    expect(alert).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('asks nothing when the caller closes the sheet, as Today does for an account reset', async () => {
    const onComplete = await submitWrittenAnswer();

    await act(async () => {
      tree.update(<CheckInSheet {...props} onClose={onClose} onComplete={onComplete} visible={false} />);
    });

    expect(alert).not.toHaveBeenCalled();
    expect(shownText(tree)).not.toContain(NOTE);
  });

  it('says Copied for two seconds after the last copy', async () => {
    await submitWrittenAnswer();
    const tap = async (label: string) => act(async () => {
      buttons(tree, label)[0].props.onPress();
    });
    const wait = async (ms: number) => act(async () => {
      jest.advanceTimersByTime(ms);
    });

    await tap('Copy my words');
    await wait(1500);
    await tap('Copied');
    await wait(1500);
    expect(buttons(tree, 'Copied')).toHaveLength(1);

    await wait(600);
    expect(buttons(tree, 'Copied')).toHaveLength(0);
    expect(buttons(tree, 'Copy my words')).toHaveLength(1);
    expect(Clipboard.setStringAsync).toHaveBeenCalledTimes(2);
  });

  it('puts the copy action before Close', async () => {
    await submitWrittenAnswer();

    // The order a screen reader meets them in, after the close button of the sheet.
    const labels = tree.root.findAll((node) => node.type === TouchableOpacity)
      .map((node) => node.props.accessibilityLabel)
      .filter((label) => label === 'Copy my words' || label === 'Close');
    expect(labels).toEqual(['Copy my words', 'Close']);
  });

  it('ignores a tap outside the sheet while it holds words', async () => {
    await submitWrittenAnswer();

    await act(async () => {
      backdrop().props.onPress?.();
    });

    // Ignored: it does not close, and it asks nothing.
    expect(alert).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(shownText(tree)).toContain(NOTE);
  });

  it('closes on a tap outside the sheet while the reader is still answering', async () => {
    tree = await open({ onClose });
    await press(tree, 'Struggling');

    await act(async () => {
      backdrop().props.onPress();
    });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('offers only Close when the reader wrote no words', async () => {
    tree = await open({ onClose, onComplete: () => false });
    await tapThroughCheckIn(tree);

    const text = shownText(tree);
    expect(text).toContain('Not saved');
    expect(text).toContain(REASON);
    expect(text).not.toContain(HINT);
    // A tapped suggestion is not the reader's writing.
    expect(text).not.toContain('Work stress');
    expect(buttons(tree, 'Copy my words')).toHaveLength(0);

    await press(tree, 'Close');
    expect(alert).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps a note the reader wrote after a tapped suggestion', async () => {
    tree = await open({ onClose, onComplete: () => false });
    await press(tree, 'Struggling');
    await press(tree, 'Work stress');
    await write(NOTE);
    await press(tree, 'Submit note');

    expect(shownText(tree)).not.toContain('Work stress');
    await press(tree, 'Copy my words');
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(NOTE);
  });

  it('keeps a typed answer that reads the same as a suggestion', async () => {
    tree = await open({ onClose, onComplete: () => false });
    await writeAnswerAndNote('Work stress');

    await press(tree, 'Copy my words');

    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(`Work stress\n\n${NOTE}`);
  });

  it('opens empty the next time', async () => {
    const onComplete = await submitWrittenAnswer();

    await act(async () => {
      tree.update(<CheckInSheet {...props} onClose={onClose} onComplete={onComplete} visible={false} />);
    });
    await act(async () => {
      tree.update(<CheckInSheet {...props} onClose={onClose} onComplete={onComplete} visible />);
    });

    const text = shownText(tree);
    expect(text).toContain('How are you?');
    expect(text).not.toContain('Not saved');
    expect(text).not.toContain(NOTE);
  });

  it('says the message to a screen reader, and none of the words', async () => {
    await submitWrittenAnswer();

    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith(`Not saved. ${REASON} ${HINT}`);
    await press(tree, 'Copy my words');
    expect(announce).toHaveBeenLastCalledWith('Copied');
    const said = JSON.stringify(announce.mock.calls);
    expect(said).not.toContain(ANSWER);
    expect(said).not.toContain(NOTE);
  });

  it('says nothing when the caller closes the sheet as it refuses', async () => {
    // Today does this for an account reset: it closes the sheet and shows an alert.
    const onComplete = jest.fn(() => {
      tree.update(<CheckInSheet {...props} onClose={onClose} onComplete={onComplete} visible={false} />);
      return false;
    });
    tree = await open({ onClose, onComplete });
    await writeAnswerAndNote();

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(announce).not.toHaveBeenCalled();
    expect(shownText(tree)).not.toContain(NOTE);
  });

  it('writes none of the words to the console or to a label', async () => {
    const consoleSpies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) => jest.spyOn(console, method).mockImplementation(() => undefined));
    await submitWrittenAnswer();
    await press(tree, 'Copy my words');

    const logged = JSON.stringify(consoleSpies.map((spy) => spy.mock.calls));
    consoleSpies.forEach((spy) => spy.mockRestore());
    expect(logged).not.toContain(ANSWER);
    expect(logged).not.toContain(NOTE);
    const labelled = tree.root.findAll((node) => (
      [node.props.accessibilityLabel, node.props['aria-label'], node.props.accessibilityHint, node.props.testID]
        .some((value) => typeof value === 'string' && (value.includes(ANSWER) || value.includes(NOTE)))
    ));
    expect(labelled).toHaveLength(0);
  });

  it('has no logger, error reporter, or analytics to send the words to', () => {
    const source = readFileSync(join(__dirname, '../CheckInSheet.tsx'), 'utf8');

    expect(source).not.toMatch(/from '@\/lib\/(logger|bug-logger|sentry|report-error|analytics)[^']*'/);
    expect(source).not.toMatch(/console\./);
  });
});

describe('CheckInSheet crisis help', () => {
  const HELP = 'Call or text 988';
  let tree: renderer.ReactTestRenderer;

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    act(() => tree.unmount());
    jest.useRealTimers();
  });

  const write = (words: string) => act(async () => {
    tree.root.findByType(TextInput).props.onChangeText(words);
  });

  it('shows help for a typed answer, through the note and after saving', async () => {
    tree = await open({ onComplete: jest.fn(() => true) });
    await press(tree, 'Struggling');
    await press(tree, 'Type my own answer');
    expect(shownText(tree)).not.toContain(HELP);
    await write('I want to die');
    expect(shownText(tree)).toContain(HELP);

    await press(tree, 'Submit answer');
    expect(shownText(tree)).toContain(HELP);

    await press(tree, 'Skip this step');
    expect(shownText(tree)).toContain(HELP);
    expect(celebrates(shownText(tree))).toBe(false);
  });

  it('shows help for a note, and hides it when the words are gone', async () => {
    tree = await open();
    await press(tree, 'Struggling');
    await press(tree, 'Work stress');
    await write('I feel suicidal');
    expect(shownText(tree)).toContain(HELP);
    await write('Work is heavy this week');
    expect(shownText(tree)).not.toContain(HELP);
  });

  it('keeps help on screen when the check-in could not be saved', async () => {
    tree = await open({ onComplete: jest.fn(() => false) });
    await press(tree, 'Struggling');
    await press(tree, 'Work stress');
    await write('I feel suicidal');
    await press(tree, 'Submit note');
    expect(shownText(tree)).toContain('Not saved');
    expect(shownText(tree)).toContain(HELP);
  });
});

describe('CheckInSheet keeps what the reader has given', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    props.onClose.mockClear();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    (Alert.alert as jest.Mock).mockClear();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  const type = (tree: renderer.ReactTestRenderer, text: string) =>
    act(async () => { tree.root.findByType(TextInput).props.onChangeText(text); });
  const value = (tree: renderer.ReactTestRenderer) => tree.root.findByType(TextInput).props.value;

  it('shows the mood, the typed answer and the note again after Back', async () => {
    const tree = await open();
    await press(tree, 'Good');
    await press(tree, 'Type my own answer');
    await type(tree, 'A long week');
    await press(tree, 'Submit answer');
    await type(tree, 'Grateful anyway');

    await press(tree, 'Back');
    expect(value(tree)).toBe('A long week');
    await press(tree, 'Back');
    expect(buttons(tree, 'Good')[0].props.accessibilityState).toEqual({ checked: true });
    expect(buttons(tree, 'Low')[0].props.accessibilityState).toEqual({ checked: false });

    await press(tree, 'Good');
    await press(tree, 'Submit answer');
    expect(value(tree)).toBe('Grateful anyway');
  });

  it('offers Continue only to a reader who came back', async () => {
    const continueButtons = (t: renderer.ReactTestRenderer) =>
      t.root.findAll((node) => node.type === TouchableOpacity && node.findAllByProps({ children: 'Continue' }).length > 0);
    const tree = await open();
    expect(continueButtons(tree)).toHaveLength(0);
    await press(tree, 'Good');
    expect(continueButtons(tree)).toHaveLength(0);
    await press(tree, 'Work stress');
    await press(tree, 'Back');
    await act(async () => { continueButtons(tree)[0].props.onPress(); });
    await act(async () => { jest.advanceTimersByTime(400); });
    expect(shownText(tree)).toContain('Anything to add?');
    await press(tree, 'Back');
    await press(tree, 'Back');
    await act(async () => { continueButtons(tree)[0].props.onPress(); });
    await act(async () => { jest.advanceTimersByTime(400); });
    expect(shownText(tree)).toContain(props.question);
  });

  it('asks before it closes over words that are not saved', async () => {
    const tree = await open();
    await press(tree, 'Good');
    await press(tree, 'Work stress');
    await type(tree, 'Please help me rest');

    expect(tree.root.findByProps({ testID: 'check-in-backdrop' }).props.onPress).toBeUndefined();
    await press(tree, 'Close check-in');
    expect(props.onClose).not.toHaveBeenCalled();
    const [title, , choices] = (Alert.alert as jest.Mock).mock.calls[0];
    expect(title).toBe('Leave this check-in?');
    choices.find((choice: { text: string }) => choice.text === 'Leave').onPress();
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('closes at once when nothing was typed, and starts empty next time', async () => {
    const tree = await open();
    await press(tree, 'Good');
    await press(tree, 'Close check-in');
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(props.onClose).toHaveBeenCalledTimes(1);

    await press(tree, 'Type my own answer');
    await type(tree, 'Old words');
    await act(async () => { tree.update(<CheckInSheet {...props} visible={false} />); });
    await act(async () => { tree.update(<CheckInSheet {...props} visible />); });
    await press(tree, 'Good');
    expect(tree.root.findAllByType(TextInput)).toHaveLength(0);
  });
});
