import { memo, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { FALLOFF } from '@/constants/light';

/** The longest side a pool is drawn at. It has no detail, so a larger one is the same drawing scaled up. */
const DRAWN = 160;

interface LightPoolProps {
  width: number;
  height?: number;
  color: string;
  /** Opacity at the center. */
  strength: number;
}

/**
 * A pool of light with no rim. It is drawn once, small: whatever moves it changes
 * only the opacity and transform of the view around it.
 */
export const LightPool = memo(function LightPool({ width, height = width, color, strength }: LightPoolProps) {
  const id = `light-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const grow = Math.max(1, Math.max(width, height) / DRAWN);
  const w = width / grow;
  const h = height / grow;
  return (
    <View pointerEvents="none" style={{ width, height }}>
      <View style={[styles.drawn, { width: w, height: h, left: (width - w) / 2, top: (height - h) / 2, transform: [{ scale: grow }] }]}>
        <Svg width={w} height={h}>
          <Defs>
            <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
              {FALLOFF.map(([offset, share]) => (
                <Stop key={offset} offset={offset} stopColor={color} stopOpacity={share * strength} />
              ))}
            </RadialGradient>
          </Defs>
          <Ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} fill={`url(#${id})`} />
        </Svg>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({ drawn: { position: 'absolute' } });
