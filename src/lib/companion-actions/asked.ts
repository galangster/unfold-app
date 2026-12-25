/**
 * What a reply asks the app to do. The companion understood the reader's
 * words, however they put them, and names the action. It is checked here and
 * again by the action itself, and nothing in it can answer a question that
 * the app asks the reader, such as whether to delete something.
 */
import type { ActionArgs } from './types';
import { readTime, tidy } from './values';

export interface AskedAction {
  id: string;
  args?: ActionArgs;
  /** The reader asked for it. Otherwise it is only offered. */
  wanted: boolean;
}

/** The reply that asked, so that its card never lands under another one. */
export interface AskedByReply {
  replyId: string;
  /** Undefined from a server that leaves this to the phone. */
  actions?: AskedAction[];
}

const MAX_ASKED = 3;
/** The only arguments a reply may fill in. The others are the app's own. */
const ALLOWED = new Set(['day', 'topic', 'series', 'focus', 'value', 'text', 'name', 'reference', 'query', 'on', 'time', 'step', 'form', 'feeling']);
/** Words that are saved or shown as the reader's own. */
const WRITTEN = new Set(['text', 'name', 'topic']);
/** Half past eleven is still the morning at midday, and night in the evening. */
const usualHalf = (id: string, said: string) =>
  (id === 'reminder.evening' || (id === 'reminder.midday' && !/^\s*1[01]\b/.test(said)) ? 'PM' : 'AM');

function readArgs(id: string, value: unknown): ActionArgs | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const args: ActionArgs = {};
  for (const [name, said] of Object.entries(value)) {
    if (!ALLOWED.has(name)) continue;
    if (typeof said === 'boolean' || (typeof said === 'number' && Number.isFinite(said))) args[name] = said;
    if (typeof said !== 'string' || !said.trim()) continue;
    const time = name === 'time' ? readTime(said, usualHalf(id, said)) : null;
    if (name === 'time' && !time) continue;
    args[name] = time ?? (WRITTEN.has(name) ? tidy(said) : said.trim());
  }
  return Object.keys(args).length > 0 ? args : undefined;
}

/** Reads the server's list. Anything malformed is left out. */
export function readAskedActions(value: unknown): AskedAction[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.slice(0, MAX_ASKED).flatMap((item): AskedAction[] => {
    const { id, args, do: wanted } = (item ?? {}) as { id?: unknown; args?: unknown; do?: unknown };
    if (typeof id !== 'string') return [];
    const read = readArgs(id, args);
    return [{ id, ...(read ? { args: read } : {}), wanted: wanted === true }];
  });
}
