/**
 * Unfold vibration
 * What the reader's hand should feel, named by what happened. Everything the app
 * plays goes through here, so the feel of the app is an edit in one place: the
 * numbers are in constants/touch.
 *
 * On an iPhone these are written touches, played by `UnfoldTouch`. Where that is
 * missing (Android, an older build) the phone's own stand in for them.
 */

import * as Haptics from 'expo-haptics';
import { AppState } from 'react-native';
import { Bump, Hum, Notch, Scores, type Score, type ScoreName } from '@/constants/touch';
import { unfoldTouch as native } from '@/lib/unfold-touch';

/** The reader's own switch. `lib/touch-setting` keeps it. */
let allowed = true;
const wanted = () => allowed && AppState.currentState !== 'background';
/** A vibration that fails is not worth telling anyone about. */
const quietly = (felt: Promise<void> | undefined) => { felt?.catch(() => undefined); };

const Own = {
  light: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  medium: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  soft: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft),
  heavy: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy),
  select: () => Haptics.selectionAsync(),
  success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  warning: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
  error: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
} as const;

const bump = (kind: keyof typeof Own, strength = 1) => {
  if (!wanted()) return;
  if (native) native.bump(kind, strength);
  else quietly(Own[kind]());
};

/** Taps of a score that are still to come, where the phone's own stand in. */
const toCome = new Set<ReturnType<typeof setTimeout>>();

const play = ({ taps = [], swell = [], edge = 0 }: Score) => {
  if (!wanted()) return;
  if (native) {
    native.play(taps, swell, edge);
    return;
  }
  for (const [at, , crisp] of taps) {
    const own = crisp < 0.35 ? Own.soft : Own.light;
    if (at === 0) {
      quietly(own());
      continue;
    }
    const timer = setTimeout(() => {
      toCome.delete(timer);
      quietly(own());
    }, at);
    toCome.add(timer);
  }
};
const score = (name: ScoreName) => () => play(Scores[name]);
/** One turn of a breath takes the place of the one before, which someone may have paused halfway. */
const breath = (name: ScoreName) => () => {
  Touch.still();
  play(Scores[name]);
};
const within = (share: number) => Math.min(1, Math.max(0, share));

export const Touch = {
  // What a finger does.
  /** A button, row, link or icon answered. */
  tap: () => bump(Bump.tap.kind, Bump.tap.strength),
  /** Something with weight began or was confirmed. */
  press: () => bump(Bump.press.kind, Bump.press.strength),
  /** A finger on the land or the water, and other quiet moments. */
  soft: () => bump(Bump.soft.kind, Bump.soft.strength),
  /** The one big moment on a screen that has no light of its own. */
  heavy: () => bump(Bump.heavy.kind, Bump.heavy.strength),
  /** Moved from one choice to the next. */
  select: () => bump('select'),
  /** Passed a notch while dragging. `share` is how far along it is, 0 to 1. */
  notch: (share: number) => {
    const far = within(share);
    play({ taps: [[0, Notch.from.strength + Notch.more.strength * far, Notch.from.edge + Notch.more.edge * far]] });
  },

  // What came of it.
  /** Saved, highlighted, copied, moved: anything small that is now safe. */
  kept: score('kept'),
  /** Deleted or taken off. */
  gone: score('gone'),
  /** A task that took a while is done, such as a day written. Small saves are `kept`. */
  success: () => bump('success'),
  warning: () => bump('warning'),
  error: () => bump('error'),

  // What the light does.
  /** A mark fills with light. As long as `LightMove.kindle`. */
  lit: score('lit'),
  /** Something opens out from under the finger. */
  opens: score('opens'),
  /** The place that was chosen is there. */
  arrives: score('arrives'),
  /** A day, a gift or a new series opens wide. */
  blooms: score('blooms'),
  /** The largest thing the app says: a series finished, Premium begun, the tour seen to its end. */
  amen: score('amen'),
  /** The end of a day, in step with `DayFinish`. `still` ends it. */
  sunrise: (last: boolean) => play(last ? Scores.lastSunrise : Scores.sunrise),

  // The voice.
  /** It is listening. Play it before the microphone opens: the phone holds still while it records. */
  listens: score('listens'),
  /** It has stopped listening. */
  heard: score('heard'),

  // A slow breath to follow, half of it at a time.
  breathIn: breath('breathIn'),
  breathOut: breath('breathOut'),

  // Under a finger that stays down.
  /** A hum that grows with `share`, 0 to 1. Always end it with `letGo`. */
  hold: (share: number) => {
    if (!native || !wanted()) return;
    const far = within(share);
    native.hold(far * Hum.most, Hum.edge.from + Hum.edge.more * far);
  },
  letGo: () => native?.letGo(),
  /** Ends whatever is still being felt. The app calls it too, whenever it is left. */
  still: () => {
    toCome.forEach(clearTimeout);
    toCome.clear();
    native?.still();
  },
} as const;

/** Turns every vibration on or off. Only `lib/touch-setting` calls this. */
export function allowTouch(on: boolean): void {
  allowed = on;
  if (!on) Touch.still();
}
