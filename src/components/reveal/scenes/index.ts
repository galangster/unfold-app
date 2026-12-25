import type { Reveal } from '@/lib/reveal-variant';
import { firstLight } from './first-light';
import { lampForYourFeet } from './lamp-for-your-feet';
import { letThereBeLight } from './let-there-be-light';
import type { SceneSource } from './scene-kit';
import { stillWaters } from './still-waters';
import { theKnock } from './the-knock';
import { unfolding } from './unfolding';

export { sceneSource } from './scene-kit';

export const SCENE_SOURCES: Record<Reveal, SceneSource> = {
  first: firstLight,
  unfold: unfolding,
  lamp: lampForYourFeet,
  still: stillWaters,
  word: letThereBeLight,
  door: theKnock,
};
