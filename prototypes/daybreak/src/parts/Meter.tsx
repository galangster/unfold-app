import { useState } from 'react';
import { Text, View } from 'react-native';
import { useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SPACE } from '../space';
import type { Theme } from '../theme';
import { face, SIZE } from '../type';
import { Button } from './Button';

/** For trying the prototype on a phone: hold the sky on Today to see how smooth it runs. */
export function Meter({ color, top, theme, onStudio }: { color: string; top: number; theme: Theme; onStudio?: () => void }) {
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
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top, left: SPACE[6], right: SPACE[2], flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <Text style={{ ...face('uiMedium', SIZE.ui.small), color }}>{text}</Text>
      {onStudio ? <Button label="Try versions" onPress={onStudio} theme={theme} /> : null}
    </View>
  );
}
