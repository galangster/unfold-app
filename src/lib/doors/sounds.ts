import type { DoorPlace } from './openings';

/** What each door is heard to be made of as it opens. How they were made is in `assets/audio/doors/PROVENANCE.md`. */
export const DOOR_SOUNDS: Record<DoorPlace, number> = {
  ark: require('../../../assets/audio/doors/ark.m4a'),
  fold: require('../../../assets/audio/doors/fold.m4a'),
  tent: require('../../../assets/audio/doors/tent.m4a'),
  narrow: require('../../../assets/audio/doors/narrow.m4a'),
  beautiful: require('../../../assets/audio/doors/beautiful.m4a'),
  courts: require('../../../assets/audio/doors/courts.m4a'),
  garden: require('../../../assets/audio/doors/garden.m4a'),
  sea: require('../../../assets/audio/doors/sea.m4a'),
  tomb: require('../../../assets/audio/doors/tomb.m4a'),
  veil: require('../../../assets/audio/doors/veil.m4a'),
  house: require('../../../assets/audio/doors/house.m4a'),
  prison: require('../../../assets/audio/doors/prison.m4a'),
  ruin: require('../../../assets/audio/doors/ruin.m4a'),
  city: require('../../../assets/audio/doors/city.m4a'),
  pillars: require('../../../assets/audio/doors/pillars.m4a'),
  heaven: require('../../../assets/audio/doors/heaven.m4a'),
  ancient: require('../../../assets/audio/doors/ancient.m4a'),
  cave: require('../../../assets/audio/doors/cave.m4a'),
  book: require('../../../assets/audio/doors/book.m4a'),
  stable: require('../../../assets/audio/doors/stable.m4a'),
};
