/** Made for the evening's sky, from the same pads and lights as the first run's sounds. */
export const EVENING_SOUNDS = {
  /** The night while the lights are lifted, and the whole sky turning. Both loop. */
  quiet: require('../../assets/audio/evening/quiet.m4a'),
  full: require('../../assets/audio/evening/full.m4a'),
  arrive: require('../../assets/audio/evening/arrive.m4a'),
  take: require('../../assets/audio/evening/take.m4a'),
  /** One for each light, in the order they are let go. */
  go: [
    require('../../assets/audio/evening/go-1.m4a'),
    require('../../assets/audio/evening/go-2.m4a'),
    require('../../assets/audio/evening/go-3.m4a'),
    require('../../assets/audio/evening/go-4.m4a'),
    require('../../assets/audio/evening/go-5.m4a'),
  ],
  kept: [
    require('../../assets/audio/evening/kept-1.m4a'),
    require('../../assets/audio/evening/kept-2.m4a'),
    require('../../assets/audio/evening/kept-3.m4a'),
    require('../../assets/audio/evening/kept-4.m4a'),
    require('../../assets/audio/evening/kept-5.m4a'),
  ],
  verse: require('../../assets/audio/evening/verse.m4a'),
  night: require('../../assets/audio/evening/night.m4a'),
} as const;
