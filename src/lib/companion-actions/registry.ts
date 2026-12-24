/**
 * Everything the companion can do. The chat, the list of actions and the test
 * that compares this with the app's screens all read from here.
 */
import { PLACE_ACTIONS } from './places';
import { READING_ACTIONS } from './readings';
import { SETTING_ACTIONS } from './settings';
import { WRITING_ACTIONS } from './writing';
import type { ActionGroup, CompanionActionDefinition } from './types';

export const COMPANION_ACTIONS: readonly CompanionActionDefinition[] = [
  ...READING_ACTIONS,
  ...WRITING_ACTIONS,
  ...SETTING_ACTIONS,
  ...PLACE_ACTIONS,
];

const BY_ID = new Map(COMPANION_ACTIONS.map((action) => [action.id, action]));

export function companionAction(id: string): CompanionActionDefinition | undefined {
  return BY_ID.get(id);
}

export const ACTION_GROUPS: readonly { id: ActionGroup; title: string }[] = [
  { id: 'readings', title: 'Your readings' },
  { id: 'journal', title: 'Journal and prayer' },
  { id: 'bible', title: 'Bible' },
  { id: 'companion', title: 'You and me' },
  { id: 'reminders', title: 'Reminders' },
  { id: 'look', title: 'Look and sound' },
  { id: 'you', title: 'You' },
  { id: 'help', title: 'Help' },
];
