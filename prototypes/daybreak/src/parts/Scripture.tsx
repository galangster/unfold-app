import type { ReactNode } from 'react';
import { Text } from 'react-native';
import { SMALL_CAPS } from '../type';

/** The Berean Standard Bible sets the divine name in small capitals. */
export function scripture(text: string, size: number): ReactNode[] {
  return text.split(/(LORD)/).map((t, i) => (t === 'LORD' ? <Text key={i}>L<Text style={{ fontSize: size * SMALL_CAPS }}>ORD</Text></Text> : t));
}
