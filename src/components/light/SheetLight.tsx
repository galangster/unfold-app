import { StyleSheet, View } from 'react-native';
import { Glowing } from '@/constants/light';
import { Corner } from '@/constants/radius';
import { LightPool } from './LightPool';
import { RimLight } from './RimLight';
import { useLight } from './useLight';

const FALL = 150;

/** Light along the top edge of a sheet, as if the page above were lit. It is told its width, so it is there from the first frame. */
export function SheetLight({ width }: { width: number }) {
  const { light, mode } = useLight();
  return (
    <View pointerEvents="none" style={styles.edge}>
      <View style={styles.pool}>
        <LightPool width={width} height={FALL} color={light} strength={Glowing.behindWords[mode]} />
      </View>
      <RimLight />
    </View>
  );
}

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
});
