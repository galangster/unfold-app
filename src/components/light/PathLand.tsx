import { memo } from 'react';
import type { SharedValue } from 'react-native-reanimated';
import type { PathPage } from '@/lib/path-land';
import { LightField } from './LightField';
import { pathLandEffect } from './path-shader';
import type { PathUniforms } from './usePathLand';

/** The land a series is made in, over the whole page. What happens in it comes from `usePathLand`. */
export const PathLand = memo(function PathLand({ page, seconds, uniforms }: {
  page: PathPage;
  seconds: SharedValue<number>;
  uniforms: Readonly<{ value: PathUniforms }>;
}) {
  return <LightField effect={pathLandEffect()} width={page.width} height={page.height} seconds={seconds} uniforms={uniforms} />;
});
