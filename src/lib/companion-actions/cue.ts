/**
 * An action a longer message leaves room for. The companion answers first, as
 * always, and the action waits under its reply. Nothing happens on its own.
 */
import type { ActionCall } from './types';
import { tidy } from './values';

export interface ActionCue {
  call: ActionCall;
  title: string;
  label: string;
  detail?: string;
}

const LONGEST_PRAYER = 160;
const NOT_THIS = /\b(?:don['’]?t|do not|didn['’]?t|never|not) (?:want to |going to )?(?:cancel|stop|pause|quit|start)\b/i;
/** Someone else's story, or another kind of series. */
const ELSEWHERE = /\b(?:they|he|she|told me|tv)\b|\bseries of\b/i;

/** Praying told about, not asked for. */
const NOT_ASKED = /\b(?:stopped|quit|gave up|tired of|hard to|can['’]?t|don['’]?t|didn['’]?t|never|like to|love to|used to|try to)\s+(?:\w+\s+)?pray/i;
const HOW_LONG = /^(?:an?|\d+|one|two|three|five|ten|half|hours?|minutes?)\b.*\b(?:hours?|minutes?|days?|weeks?|years?)\b/i;
const CUES: [RegExp, (match: RegExpMatchArray) => ActionCue | null][] = [
  [/\b(?:please |can you |could you |will you )?pray(?:ing)? (?:for|about|over) ([^.!?\n]+)/i, (match) => {
    const about = match[1].trim();
    if (about.length > LONGEST_PRAYER || NOT_ASKED.test(match.input ?? '') || HOW_LONG.test(about) || /^(?:you|it|this|that|them|him|her|god|jesus|someone|people|others)\b/i.test(about) || /\b(?:means?|is|was)\b/i.test(about)) return null;
    const text = /^me\b/i.test(about) ? null : tidy(about);
    return text
      ? { call: { id: 'prayer.add', args: { text } }, title: 'Prayer request', detail: text, label: 'Keep this prayer' }
      : { call: { id: 'prayer.add' }, title: 'Prayer request', label: 'Write it down' };
  }],
  [/\b(?:my|this|the|these) (?:daily |current )?(?:series|devotional|readings?)\b[^.!?\n]{0,60}\b(?:isn['’]?t (?:helping|working|for me|it)|not (?:helping|connecting|for me)|boring|irrelevant|doesn['’]?t (?:fit|help|speak))|\b(?:don['’]?t like|not enjoying|tired of|not connecting with|lost interest in)\b[^.!?\n]{0,30}\b(?:series|devotional|readings?)\b/i,
    () => ({ call: { id: 'series.redirect' }, title: 'A new direction', label: 'Change direction' })],
  [/\b(?:cancel|stop|pause|quit)\b(?! (?:skipping|missing|forgetting|putting|avoiding|falling))[^.!?\n]{0,24}\b(?:series|devotional)\b/i, (match) => (ELSEWHERE.test(match.input ?? '') ? null : { call: { id: 'series.pause' }, title: 'Your series', label: 'Stop this series' })],
  [/\b(?:start|begin|want|need|try|write me)\b[^.!?\n]{0,24}\b(?:new|another|different)\b[^.!?\n]{0,12}\b(?:series|devotional)\b/i, (match) => (ELSEWHERE.test(match.input ?? '') ? null : { call: { id: 'series.new' }, title: 'New series', label: 'Start a new series' })],
  [/\b(?:want|need|going|love|like|should) (?:to )?(?:journal|write (?:this|that|it|about this) (?:down|out))\b/i, () => ({ call: { id: 'journal.write' }, title: 'Today’s journal', label: 'Open my journal' })],
  [/\b(?:keep|always) forget(?:ting)?\b[^.!?\n]{0,30}\b(?:read|reading|devotional|pray)\b|\bremind me (?:to|at|every)\b/i, () => ({ call: { id: 'reminder.daily' }, title: 'Daily reminder', label: 'Set a reminder' })],
];

export function hearCue(text: string): ActionCue | null {
  if (NOT_THIS.test(text)) return null;
  // A question about praying is not a prayer to keep, unless it asks the companion to pray.
  if (/\?\s*$/.test(text) && !/^\W*(?:please |can you |could you |will you |would you )/i.test(text)) return null;
  for (const [pattern, read] of CUES) {
    const match = text.match(pattern);
    const cue = match && read(match);
    if (cue) return cue;
  }
  return null;
}
