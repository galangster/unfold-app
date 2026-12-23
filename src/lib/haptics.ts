/**
 * Unfold vibration
 * What the reader's hand should feel, named by what happened. Every vibration
 * goes through here, so the feel of the app is an edit in one file.
 */

import * as Haptics from 'expo-haptics';

export const Touch = {
  /** A button, row, link or icon answered. */
  tap: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  /** Something with weight began or was confirmed. */
  press: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  /** A quiet moment, such as a breath or a page settling. */
  soft: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft),
  /** The one big moment on a screen. */
  heavy: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy),
  /** Moved from one choice to the next. */
  select: () => Haptics.selectionAsync(),
  success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  warning: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
  error: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
} as const;
