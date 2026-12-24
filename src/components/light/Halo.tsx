import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Glowing } from '@/constants/light';
import { Breathing } from './Breathing';
import { LightPool } from './LightPool';
import { useLight } from './useLight';

/** How far the light reaches past the button. */
const REACH = { x: 40, y: 44 };

/** Breathing light around a filled button. The fill is laid over it again, so it shows only outside. */
export function Halo({ fill, radius }: { fill: string; radius: number }) {
  const { light, mode } = useLight();
  const [size, setSize] = useState({ width: 0, height: 0 });
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setSize({ width, height });
      }}
    >
      {size.width > 0 ? (
        <Breathing style={styles.halo}>
          <LightPool width={size.width + REACH.x * 2} height={size.height + REACH.y * 2} color={light} strength={Glowing.action[mode]} />
        </Breathing>
      ) : null}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: fill, borderRadius: radius }]} />
    </View>
  );
}

const styles = StyleSheet.create({ halo: { position: 'absolute', left: -REACH.x, top: -REACH.y } });
