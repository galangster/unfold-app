import type { Ground } from '@/lib/path-land';

export const PATH_SOUNDS = {
  quiet: require('../../assets/audio/path/quiet.m4a'),
  full: require('../../assets/audio/path/full.m4a'),
  arrive: require('../../assets/audio/path/arrive.m4a'),
  give: require('../../assets/audio/path/rise.m4a'),
  write: require('../../assets/audio/path/write.m4a'),
  open: require('../../assets/audio/path/open.m4a'),
  /** Each one stands further off, and higher. */
  steps: [
    require('../../assets/audio/path/step-1.m4a'),
    require('../../assets/audio/path/step-2.m4a'),
    require('../../assets/audio/path/step-3.m4a'),
    require('../../assets/audio/path/step-4.m4a'),
    require('../../assets/audio/path/step-5.m4a'),
    require('../../assets/audio/path/step-6.m4a'),
    require('../../assets/audio/path/step-7.m4a'),
    require('../../assets/audio/path/step-8.m4a'),
    require('../../assets/audio/path/step-9.m4a'),
  ],
} as const;

export const GROUND_SOUNDS: Record<Ground, number> = {
  grass: require('../../assets/audio/path/land-grass.m4a'),
  water: require('../../assets/audio/path/land-water.m4a'),
  heights: require('../../assets/audio/path/land-heights.m4a'),
  rain: require('../../assets/audio/path/land-rain.m4a'),
  stars: require('../../assets/audio/path/land-stars.m4a'),
  dawn: require('../../assets/audio/path/land-dawn.m4a'),
};
