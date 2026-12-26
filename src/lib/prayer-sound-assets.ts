/** The sounds of the wall of prayers. How they are made is in `assets/audio/prayers/PROVENANCE.md`. */
export const PRAYER_SOUNDS = {
  /** Under one prayer, and in its place while someone prays. */
  quiet: require('../../assets/audio/prayers/quiet.m4a') as number,
  full: require('../../assets/audio/prayers/full.m4a') as number,
  near: require('../../assets/audio/prayers/near.m4a') as number,
  lit: require('../../assets/audio/prayers/lit.m4a') as number,
  amen: require('../../assets/audio/prayers/amen.m4a') as number,
  answered: require('../../assets/audio/prayers/answered.m4a') as number,
  kept: require('../../assets/audio/prayers/kept.m4a') as number,
} as const;
