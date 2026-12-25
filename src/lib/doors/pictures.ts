import type { DoorPlace } from './openings';

/** Each door on its tower, a little open. Taken with `DoorPainter` in a browser, so take them again when a door is baked anew. */
export const DOOR_PICTURES: Record<DoorPlace, number> = {
  ark: require('../../../assets/doors/pictures/ark.webp'),
  fold: require('../../../assets/doors/pictures/fold.webp'),
  tent: require('../../../assets/doors/pictures/tent.webp'),
  narrow: require('../../../assets/doors/pictures/narrow.webp'),
  beautiful: require('../../../assets/doors/pictures/beautiful.webp'),
  courts: require('../../../assets/doors/pictures/courts.webp'),
  garden: require('../../../assets/doors/pictures/garden.webp'),
  sea: require('../../../assets/doors/pictures/sea.webp'),
  tomb: require('../../../assets/doors/pictures/tomb.webp'),
  veil: require('../../../assets/doors/pictures/veil.webp'),
  house: require('../../../assets/doors/pictures/house.webp'),
  prison: require('../../../assets/doors/pictures/prison.webp'),
  ruin: require('../../../assets/doors/pictures/ruin.webp'),
  city: require('../../../assets/doors/pictures/city.webp'),
  pillars: require('../../../assets/doors/pictures/pillars.webp'),
  heaven: require('../../../assets/doors/pictures/heaven.webp'),
  ancient: require('../../../assets/doors/pictures/ancient.webp'),
  cave: require('../../../assets/doors/pictures/cave.webp'),
  book: require('../../../assets/doors/pictures/book.webp'),
  stable: require('../../../assets/doors/pictures/stable.webp'),
};
