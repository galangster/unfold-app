/**
 * Everything the companion can do. The chat, the list of actions and the test
 * that compares this with the app's screens all read from here.
 */
import { MEMORY_ACTIONS } from './memory';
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
  ...MEMORY_ACTIONS,
];

const BY_ID = new Map(COMPANION_ACTIONS.map((action) => [action.id, action]));

export function companionAction(id: string): CompanionActionDefinition | undefined {
  return BY_ID.get(id);
}

/**
 * What a reply may ask for. The app's own ways back stay out, and so does a
 * new chat, which would take the reader away from the reply that opened it.
 */
export const ASKABLE_ACTION_IDS: readonly string[] = COMPANION_ACTIONS
  .filter(({ id, internal }) => !internal && id !== 'chat.new')
  .map(({ id }) => id);

/** What only members can do, so a reply never offers it to anyone else unasked. */
export const MEMBER_ACTION_IDS: ReadonlySet<string> = new Set(COMPANION_ACTIONS.filter(({ member }) => member).map(({ id }) => id));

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
