import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { readModel, type Model } from './model';
import type { DoorPlace } from './openings';

/** Made ahead of time by `scripts/doors/bake.ts`. */
const FILES: Record<DoorPlace | 'tower', number> = {
  tower: require('../../../assets/doors/tower.bin'),
  ark: require('../../../assets/doors/ark.bin'),
  fold: require('../../../assets/doors/fold.bin'),
  tent: require('../../../assets/doors/tent.bin'),
  narrow: require('../../../assets/doors/narrow.bin'),
  beautiful: require('../../../assets/doors/beautiful.bin'),
  courts: require('../../../assets/doors/courts.bin'),
  garden: require('../../../assets/doors/garden.bin'),
  sea: require('../../../assets/doors/sea.bin'),
  tomb: require('../../../assets/doors/tomb.bin'),
  veil: require('../../../assets/doors/veil.bin'),
  house: require('../../../assets/doors/house.bin'),
  prison: require('../../../assets/doors/prison.bin'),
  ruin: require('../../../assets/doors/ruin.bin'),
  city: require('../../../assets/doors/city.bin'),
  pillars: require('../../../assets/doors/pillars.bin'),
  heaven: require('../../../assets/doors/heaven.bin'),
  ancient: require('../../../assets/doors/ancient.bin'),
  cave: require('../../../assets/doors/cave.bin'),
  book: require('../../../assets/doors/book.bin'),
  stable: require('../../../assets/doors/stable.bin'),
};

const read = new Map<DoorPlace | 'tower', Promise<Model>>();

/** The shape of a door or the tower. It is read once. */
export function loadDoor(name: DoorPlace | 'tower'): Promise<Model> {
  const known = read.get(name);
  if (known) return known;
  const loading = (async () => {
    const { localUri } = await Asset.fromModule(FILES[name]).downloadAsync();
    if (!localUri) throw new Error(`The door ${name} is not in the app`);
    return readModel(await new File(localUri).bytes());
  })();
  read.set(name, loading);
  loading.catch(() => read.delete(name));
  return loading;
}
