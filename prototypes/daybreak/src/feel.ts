import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** What the hand feels. Few, soft, and only when something lands. */
const can = Platform.OS === 'ios';
const tap = (s: Haptics.ImpactFeedbackStyle) => () => { if (can) void Haptics.impactAsync(s).catch(() => undefined); };
export const feel = {
  soft: tap(Haptics.ImpactFeedbackStyle.Soft),
  light: tap(Haptics.ImpactFeedbackStyle.Light),
  tick: () => { if (can) void Haptics.selectionAsync().catch(() => undefined); },
};
