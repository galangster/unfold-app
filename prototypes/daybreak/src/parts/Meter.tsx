import { useState } from 'react';
import { Text } from 'react-native';
import { useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { face, SIZE } from '../type';

/** For trying the prototype on a phone: hold the sky on Today to see how smooth it runs. */
export function Meter({ color, top }: { color: string; top: number }) {
  const [text, setText] = useState('');
  const seen = useSharedValue({ n: 0, ms: 0, worst: 0 });
  useFrameCallback((f) => {
    'worklet';
    const dt = f.timeSincePreviousFrame ?? 0;
    const s = seen.value;
    const next = { n: s.n + 1, ms: s.ms + dt, worst: Math.max(s.worst, dt) };
    if (next.ms < 1000) { seen.value = next; return; }
    scheduleOnRN(setText, `${Math.round((next.n * 1000) / next.ms)} a second, slowest ${Math.round(next.worst)} ms`);
    seen.value = { n: 0, ms: 0, worst: 0 };
  });
  return <Text style={{ position: 'absolute', top, left: 24, ...face('uiMedium', SIZE.ui.small), color }}>{text}</Text>;
}
