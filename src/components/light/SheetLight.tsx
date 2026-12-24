import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { alpha } from '@/components/ui/utils/alpha';
import { Glowing } from '@/constants/light';
import { Corner } from '@/constants/radius';
import { Stroke } from '@/constants/spacing';
import { LightPool } from './LightPool';
import { useLight } from './useLight';

const FALL = 150;

/** Light along the top edge of a sheet, as if the page above were lit. */
export function SheetLight() {
  const { light, mode } = useLight();
  const [width, setWidth] = useState(0);
  return (
    <View
      pointerEvents="none"
      onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
      style={styles.edge}
    >
      {width > 0 ? (
        <View style={styles.pool}>
          <LightPool width={width} height={FALL} color={light} strength={Glowing.behindWords[mode]} />
        </View>
      ) : null}
      <LinearGradient
        colors={[alpha(light, 0), alpha(light, Glowing.sun[mode]), alpha(light, 0)]}
        start={START}
        end={END}
        style={styles.rim}
      />
    </View>
  );
}

const START = { x: 0.1, y: 0 };
const END = { x: 0.9, y: 0 };

const styles = StyleSheet.create({
  edge: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: FALL / 2,
    overflow: 'hidden',
    borderTopLeftRadius: Corner.sheet,
    borderTopRightRadius: Corner.sheet,
  },
  pool: { position: 'absolute', top: -FALL / 2, left: 0 },
  rim: { position: 'absolute', top: 0, left: 0, right: 0, height: Stroke.line },
});
