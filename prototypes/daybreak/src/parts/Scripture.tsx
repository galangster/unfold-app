import type { ReactNode } from 'react';
import { Text } from 'react-native';
import { SMALL_CAPS } from '../type';

// A browser gives smaller letters a line of their own, a little lower, and that would push the lines apart. With none, they sit in the line they are in.
const LINE = process.env.EXPO_OS === 'web' ? { lineHeight: 0 } : null;

/** The Berean Standard Bible sets the divine name in small capitals. */
export function scripture(text: string, size: number): ReactNode[] {
  return text.split(/(LORD)/).map((t, i) => (t === 'LORD' ? <Text key={i}>L<Text style={[{ fontSize: size * SMALL_CAPS }, LINE]}>ORD</Text></Text> : t));
}
