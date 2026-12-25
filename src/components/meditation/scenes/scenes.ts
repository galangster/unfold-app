import { lineEffect } from '@/components/light/light-lines';
import { DOOR_KIT, DOORS } from './doors';
import { SCENE_KIT, SCENE_MAIN } from './scene-kit';
import { SKIES, SKY_KIT } from './skies';

export type SkyName = keyof typeof SKIES;
export type DoorName = keyof typeof DOORS;

export const skyEffect = (name: SkyName) => lineEffect(`sky ${name}`, SCENE_KIT + SKY_KIT + SKIES[name] + SCENE_MAIN);
export const doorEffect = (name: DoorName) => lineEffect(`door ${name}`, SCENE_KIT + DOOR_KIT + DOORS[name] + SCENE_MAIN);
