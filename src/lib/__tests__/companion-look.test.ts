import { COMPANION_LOOK_STORAGE_KEY, COMPANION_SHAPES, COMPANION_SHAPE_LABELS, useCompanionLook } from '../companion-look';
import { mmkvStorage } from '../mmkv-storage';

const reopenedWith = async (state: object) => {
  mmkvStorage.setItem(COMPANION_LOOK_STORAGE_KEY, JSON.stringify({ state, version: 0 }));
  await useCompanionLook.persist.rehydrate();
  const { shape, tone, halo } = useCompanionLook.getState();
  return { shape, tone, halo };
};

describe('the look a reader gave their companion', () => {
  beforeEach(() => useCompanionLook.getState().reset());

  it('keeps the color and halo of a reader who chose them before there were shapes', async () => {
    expect(await reopenedWith({ tone: 'rose', halo: 'laurel' })).toEqual({ shape: 'pearl', tone: 'rose', halo: 'laurel' });
  });

  it('keeps a chosen shape', async () => {
    useCompanionLook.getState().setShape('lion');
    const saved = JSON.parse(mmkvStorage.getItem(COMPANION_LOOK_STORAGE_KEY) as string) as { state: object };
    useCompanionLook.getState().reset();
    expect(await reopenedWith(saved.state)).toEqual({ shape: 'lion', tone: 'pearl', halo: 'ring' });
  });

  it('starts over from a shape that is only for a moment, or unknown', async () => {
    expect((await reopenedWith({ shape: 'bell' })).shape).toBe('pearl');
    expect((await reopenedWith({ shape: 7 })).shape).toBe('pearl');
  });

  it('names every shape once', () => {
    expect(new Set(COMPANION_SHAPES.map((shape) => COMPANION_SHAPE_LABELS[shape])).size).toBe(COMPANION_SHAPES.length);
  });
});
