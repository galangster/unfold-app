import { memo, useId, useMemo } from 'react';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { FALLOFF, Glowing } from '@/constants/light';
import { pictureGeometry, PICTURE_BOX, planSky, type SkyFigure } from '@/lib/sky-figures';
import { SkyPicture } from './SkyPicture';
import { useLight } from './useLight';

/**
 * What the days of one series have drawn so far. Once every one of them is read
 * it is the whole picture; until then only the stars that are out, and the lines
 * between them, so the picture stays a surprise.
 */
export const SeriesPicture = memo(function SeriesPicture({ figure, width, kept, next }: {
  figure: SkyFigure;
  width: number;
  /** One for each day, the first day first. */
  kept: readonly boolean[];
  /** The day that waits, from 0, for the series being read now. */
  next?: number;
}) {
  const { light, mode } = useLight();
  const glow = `series-star-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const { stars, lines } = useMemo(() => planSky(figure, kept.length), [figure, kept.length]);
  if (kept.length > 0 && kept.every(Boolean)) return <SkyPicture figure={figure} width={width} still />;
  const out = stars.filter((_, day) => kept[day]);
  const waits = next === undefined ? undefined : stars[next];
  return (
    <Svg width={width} height={pictureGeometry(width).height} viewBox={PICTURE_BOX} pointerEvents="none">
      <Defs>
        <RadialGradient id={glow} cx="50%" cy="50%" r="50%">
          {FALLOFF.map(([offset, share]) => <Stop key={offset} offset={offset} stopColor={light} stopOpacity={share * Glowing.mark[mode]} />)}
        </RadialGradient>
      </Defs>
      <Path
        d={lines.filter(({ from, to }) => kept[from] && kept[to]).map(({ from, to }) => `M${stars[from].x} ${stars[from].y} L${stars[to].x} ${stars[to].y}`).join(' ') || 'M0 0'}
        fill="none" stroke={light} strokeWidth={0.7} strokeLinecap="round"
      />
      {out.map(({ x, y }) => <Circle key={`glow-${x}-${y}`} cx={x} cy={y} r={7} fill={`url(#${glow})`} />)}
      {out.map(({ x, y }) => <Circle key={`star-${x}-${y}`} cx={x} cy={y} r={1.5} fill={light} />)}
      {waits ? <Circle cx={waits.x} cy={waits.y} r={2.4} fill="none" stroke={light} strokeWidth={0.6} /> : null}
    </Svg>
  );
});
