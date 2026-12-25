import { Alert, Keyboard, type AlertButton, type AlertOptions } from 'react-native';

/**
 * Questions and short answers in the middle of the screen, in Unfold's own look.
 * `showDialog` takes what `Alert.alert` takes, so it can be called from anywhere,
 * also outside React. `DialogHost` in the root layout draws it.
 *
 * Without a host, such as while the app is starting or has failed, the phone's
 * own alert says it instead: a question is never lost.
 */

export interface Dialog {
  id: number;
  title: string;
  message?: string;
  choices: AlertButton[];
  options?: AlertOptions;
}

type DialogArguments = [title: string, message?: string, choices?: AlertButton[], options?: AlertOptions];

let waiting: Dialog[] = [];
/** Answered, and still fading from the screen. */
const answered = new Set<number>();
let hosts = 0;
let nextId = 1;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

export function showDialog(...question: DialogArguments): void {
  if (hosts === 0) {
    Alert.alert(...question);
    return;
  }
  const [title, message, choices, options] = question;
  // The keyboard would sit over the lower half of the question.
  Keyboard.dismiss();
  waiting = [...waiting, { id: nextId++, title, message, choices: choices?.length ? choices : [{ text: 'OK' }], options }];
  tell();
}

/** The one on screen. The others wait their turn. */
export const currentDialog = (): Dialog | null => waiting[0] ?? null;

export function subscribeDialogs(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Takes the one answer a question gets. False when it has already had it. */
export function answerDialog(id: number): boolean {
  if (answered.has(id) || !waiting.some((dialog) => dialog.id === id)) return false;
  answered.add(id);
  return true;
}

/** Takes an answered one off the screen. */
export function clearDialog(id: number): void {
  const left = waiting.filter((dialog) => dialog.id !== id);
  if (left.length === waiting.length) return;
  answered.delete(id);
  waiting = left;
  tell();
}

/** Says that dialogs can be drawn. The answer takes that back, and hands what is still open to the phone. */
export function registerDialogHost(): () => void {
  hosts += 1;
  return () => {
    hosts -= 1;
    if (hosts > 0) return;
    const left = waiting.filter((dialog) => !answered.has(dialog.id));
    waiting = [];
    answered.clear();
    for (const { title, message, choices, options } of left) Alert.alert(title, message, choices, options);
  };
}

/**
 * What a way out that is not a button means: Android's back button or the
 * VoiceOver escape. It is Cancel where there is one, and the only answer where
 * there is only one. A question with no such answer stays.
 */
export function wayOut({ choices, options }: Dialog): (() => void) | null {
  const cancel = choices.find((choice) => choice.style === 'cancel') ?? (choices.length === 1 ? choices[0] : undefined);
  if (options?.cancelable && options.onDismiss) return options.onDismiss;
  if (cancel) return () => { cancel.onPress?.(); };
  return options?.cancelable ? () => {} : null;
}
