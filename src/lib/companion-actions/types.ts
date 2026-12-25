import type { CompanionForm } from '@/lib/companion-forms';
import type { CompanionMood, CompanionReaction } from '@/lib/companion-life';

/** What an action was asked to work on. Kept with the chat, so plain values only. */
export type ActionArgs = Record<string, string | number | boolean>;

export interface ActionCall {
  id: string;
  args?: ActionArgs;
}

export interface ActionHref {
  pathname: string;
  params?: Record<string, string>;
}

export interface ActionOption {
  label: string;
  call: ActionCall;
  destructive?: boolean;
}

/**
 * Where an action stands.
 *  offered  — waits for the reader to choose one of its options
 *  asking   — waits for the reader's next words, which fill `ask`
 *  done     — carried out, and undoable when it has `undo`
 *  opened   — took the reader somewhere, and can again
 */
export type ActionState = 'offered' | 'asking' | 'done' | 'opened' | 'undone' | 'dismissed' | 'failed';

/** The part of an action that is stored with the companion's message. */
export interface CompanionActionRecord {
  id: string;
  state: ActionState;
  title: string;
  detail?: string;
  args?: ActionArgs;
  options?: ActionOption[];
  /** It waits under a reply of the companion's own, which keeps its buttons. */
  follows?: boolean;
  /** The label of the choice that changes nothing. */
  keep?: string;
  /** The argument the reader's next words fill. On an offer, only words that name something do. */
  ask?: string;
  /** What else was asked for with it, done once the reader has answered this. */
  then?: ActionCall[];
  undo?: ActionCall;
  open?: { label: string; href: ActionHref };
}

/** What an action answers with: words for the companion, and its card. */
export interface ActionOutcome extends Omit<CompanionActionRecord, 'id' | 'args'> {
  text: string;
  /** The words say something the card does not, so a reply of the companion's own never replaces them. */
  wordsMatter?: boolean;
  /** Leave for `open` as soon as the words have been seen. */
  go?: boolean;
  form?: CompanionForm;
  mood?: CompanionMood;
  reaction?: CompanionReaction;
}

/** What an action may use besides the stores. */
export interface ActionContext {
  now: Date;
  isPremium: boolean;
  /** Writing is for members. False means the offer or the paywall is open. */
  gate: () => boolean;
  /** Asks before it pauses a current series, then opens the intake. */
  startNewSeries: () => void;
  /** Stops a reply that is still being written. */
  stopReply: () => void;
  newChat: () => void;
  openChatHistory: () => void;
  /** Whether the chat that asked is still in front. */
  isCurrent: () => boolean;
}

export type ActionGroup = 'readings' | 'journal' | 'bible' | 'reminders' | 'look' | 'you' | 'companion' | 'help';

export type ActionIcon =
  | 'book' | 'plus' | 'pause' | 'play' | 'trash' | 'compass' | 'pencil' | 'pray' | 'note' | 'search' | 'bookmark'
  | 'heart' | 'bell' | 'moon' | 'sun' | 'palette' | 'text' | 'sound' | 'vibration' | 'chat' | 'spark' | 'gear' | 'gift' | 'help'
  | 'share' | 'crown' | 'clock' | 'fire' | 'user';

export interface CompanionActionDefinition {
  id: string;
  group: ActionGroup;
  icon: ActionIcon;
  /** Its name in the list of everything the companion can do. */
  title: string;
  /** Words that ask for it, shown as the example and understood as typed. */
  example: string;
  /** Kept out of the list: another action uses it, for example to undo. */
  internal?: boolean;
  /** Only members can do it, so a reply never offers it to anyone else unasked. */
  member?: boolean;
  /** False for words that only look like this request. They get a reply instead. */
  hears?: (args: ActionArgs) => boolean;
  run: (args: ActionArgs, context: ActionContext) => ActionOutcome | Promise<ActionOutcome>;
}
