import { EMPTY_SOAP_RESPONSES, normalizeSoapResponses, SOAP_FIELDS } from './journal-entry-state';
import type { JournalEntry, PrayerRequest, SoapResponses } from './store';
import { compositeId } from './sync-ids';
import { holdsWholeWords, mergeTextThreeWay } from './text-merge';

/**
 * One journal entry per (devotionalId, dayNumber).
 *
 * Entry ids used to be random per device, so the same day written on two
 * devices produced two server rows; every day-keyed lookup is a first-match
 * `find`, so the second entry stayed invisible locally while still syncing.
 * Deriving the id from the day makes both devices write the same row.
 */
export function canonicalJournalEntryId(devotionalId: string, dayNumber: number): string {
  return compositeId(devotionalId, dayNumber);
}

function dayKey(entry: Pick<JournalEntry, 'devotionalId' | 'dayNumber'>): string {
  return `${entry.devotionalId}|${entry.dayNumber}`;
}

/** Oldest first; an entry without a timestamp sorts as oldest. */
function byUpdatedAtAscending(a: JournalEntry, b: JournalEntry): number {
  return (a.updatedAt ?? a.createdAt ?? '').localeCompare(b.updatedAt ?? b.createdAt ?? '');
}

/**
 * Join two versions of one text field without losing either. Identical or
 * contained text collapses; genuinely different text is kept in chronological
 * order separated by a blank line, because a merge must never silently delete
 * something the user wrote.
 */
function mergeText(existing: string, incoming: string): string {
  const older = existing.trim();
  const newer = incoming.trim();
  if (!newer) return existing;
  if (!older) return incoming;
  if (older === newer || older.includes(newer)) return existing;
  if (newer.includes(older)) return incoming;
  return `${existing}\n\n${incoming}`;
}

function mergeSoap(
  existing: SoapResponses | undefined,
  incoming: SoapResponses | undefined,
): SoapResponses | undefined {
  const older = normalizeSoapResponses(existing);
  const newer = normalizeSoapResponses(incoming);
  if (!older) return newer;
  if (!newer) return older;
  const merged = { ...older };
  for (const field of SOAP_FIELDS) {
    merged[field] = mergeText(older[field], newer[field]);
  }
  return merged;
}

function mergeQuestionResponses(
  existing: JournalEntry['questionResponses'],
  incoming: JournalEntry['questionResponses'],
): JournalEntry['questionResponses'] {
  if (!existing?.length) return incoming;
  if (!incoming?.length) return existing;
  // The newer list already holds every older response: keep it as it is.
  if (existing.every((qr) => incoming.some((candidate) => (
    candidate.question === qr.question && mergeText(qr.response, candidate.response) === candidate.response
  )))) return incoming;
  const merged = existing.map((qr) => ({ ...qr }));
  for (const candidate of incoming) {
    const match = merged.find((qr) => qr.question === candidate.question);
    if (match) match.response = mergeText(match.response, candidate.response);
    else merged.push({ ...candidate });
  }
  return merged;
}

/**
 * Pairs each older prayer with a distinct newer one: by id first, then by
 * text. No newer prayer stands for two older ones, so a merge keeps every
 * prayer's own id.
 */
function pairPrayers(existing: PrayerRequest[], incoming: PrayerRequest[]): Map<PrayerRequest, PrayerRequest> {
  const pairs = new Map<PrayerRequest, PrayerRequest>();
  const taken = new Set<PrayerRequest>();
  const matchers = [
    (left: PrayerRequest, right: PrayerRequest) => left.id === right.id,
    (left: PrayerRequest, right: PrayerRequest) => left.text.trim() === right.text.trim(),
  ];
  for (const matches of matchers) {
    for (const prayer of existing) {
      if (pairs.has(prayer)) continue;
      const newer = incoming.find((candidate) => !taken.has(candidate) && matches(prayer, candidate));
      if (!newer) continue;
      pairs.set(prayer, newer);
      taken.add(newer);
    }
  }
  return pairs;
}

/** When this copy last decided its answer: the reader's toggle, else the answer's own time. */
export function answerDecidedAt(prayer: PrayerRequest): string | undefined {
  return prayer.answerChangedAt ?? (prayer.isAnswered ? prayer.answeredAt : undefined);
}

type How = Pick<PrayerRequest, 'how' | 'howChangedAt'>;

/** The words on how it was answered that were written last. An emptied line is '', and stays empty. */
function laterHow(older: PrayerRequest, newer: PrayerRequest): How {
  const { how, howChangedAt } = (older.howChangedAt ?? '') > (newer.howChangedAt ?? '') || newer.how === undefined ? older : newer;
  return { ...(how === undefined ? {} : { how }), ...(howChangedAt === undefined ? {} : { howChangedAt }) };
}

function mergePrayerRequests(
  existing: PrayerRequest[] | undefined,
  incoming: PrayerRequest[] | undefined,
  howOf: (older: PrayerRequest, newer: PrayerRequest) => How = laterHow,
): PrayerRequest[] | undefined {
  if (!existing?.length) return incoming;
  if (!incoming?.length) return existing;
  const pairs = pairPrayers(existing, incoming);
  // A prayer in both keeps the newer entry's copy. The newer entry is not
  // always the newer decision about the prayer: a text repair carries the
  // prayer as it last saw it. So the later decision wins: a reader's toggle,
  // or the answer itself, and its time travels with it even when both copies
  // agree. A copy with no decision never undoes an answer, and a later "not
  // answered" stands.
  const olderByNewer = new Map([...pairs].map(([older, newer]) => [newer, older] as const));
  const keepAnswer = (newer: PrayerRequest): PrayerRequest => {
    const older = olderByNewer.get(newer);
    if (!older) return newer;
    const olderDecidedAt = answerDecidedAt(older);
    const newerDecidedAt = answerDecidedAt(newer);
    const newerWins = !olderDecidedAt || (newerDecidedAt !== undefined && newerDecidedAt >= olderDecidedAt);
    const decided = newerWins ? newer : older;
    const told = howOf(older, newer);
    if (newer.isAnswered === decided.isAnswered
      && newer.answeredAt === decided.answeredAt
      && newer.answerChangedAt === decided.answerChangedAt
      && newer.how === told.how
      && newer.howChangedAt === told.howChangedAt) return newer;
    return {
      ...newer,
      isAnswered: decided.isAnswered,
      answeredAt: decided.answeredAt,
      answerChangedAt: decided.answerChangedAt,
      ...told,
    };
  };
  // The newer list already holds every older prayer: keep it, answers kept.
  if (pairs.size === existing.length) {
    const kept = incoming.map(keepAnswer);
    return kept.every((prayer, index) => prayer === incoming[index]) ? incoming : kept;
  }
  const merged = existing.map((prayer) => {
    const newer = pairs.get(prayer);
    return newer ? keepAnswer(newer) : prayer;
  });
  const paired = new Set(pairs.values());
  for (const prayer of incoming) if (!paired.has(prayer)) merged.push(prayer);
  return merged;
}

function mergeStringList(
  existing: string[] | undefined,
  incoming: string[] | undefined,
): string[] | undefined {
  if (!existing?.length) return incoming;
  if (!incoming?.length) return existing;
  // The newer list already holds every older value: keep it, order included.
  if (existing.every((value) => incoming.includes(value))) return incoming;
  const merged = [...existing];
  for (const value of incoming) if (!merged.includes(value)) merged.push(value);
  return merged;
}

/**
 * Rebase an unsaved draft onto text a merge changed under it. `base` is the
 * text the draft was edited from and `merged` is that text after the merge.
 * The draft's edits take the base's place inside the merged text, so text
 * the merge brought in survives the next save. A field with no edits takes
 * the merged text. When the base cannot be found, the draft follows the
 * merged text, so nothing is dropped.
 */
export function rebaseJournalDraft(base: string, merged: string, draft: string): string {
  // The merged text already is the draft, as when the editor's own save comes back.
  if (merged === draft) return draft;
  if (merged === base) return draft;
  if (draft === base) return merged;
  // The merge already holds the draft's additions, as when another device
  // saved the same words and more. Rebasing again would repeat them. A draft
  // started on an empty field counts too: all of it is the reader's addition.
  if (draft.trim() && draft.includes(base) && holdsWholeWords(merged, draft)) return merged;
  const at = base.trim() ? merged.indexOf(base) : -1;
  if (at >= 0) return `${merged.slice(0, at)}${draft}${merged.slice(at + base.length)}`;
  // The merge replaced the base with the draft's own words, as when both
  // devices made the same edit. Appending the draft would repeat them.
  if (draft.trim() && holdsWholeWords(merged, draft)) return merged;
  return mergeTextThreeWay(base, merged, draft);
}

/** Fold `incoming` (the newer entry) into `base`, losing no user text. */
function mergePair(base: JournalEntry, incoming: JournalEntry): JournalEntry {
  return {
    ...base,
    content: mergeText(base.content ?? '', incoming.content ?? ''),
    journalMode: incoming.journalMode ?? base.journalMode,
    soapResponses: mergeSoap(base.soapResponses, incoming.soapResponses),
    questionResponses: mergeQuestionResponses(base.questionResponses, incoming.questionResponses),
    prayerRequests: mergePrayerRequests(base.prayerRequests, incoming.prayerRequests),
    deeperQuestions: mergeStringList(base.deeperQuestions, incoming.deeperQuestions),
    createdAt: [base.createdAt, incoming.createdAt].filter(Boolean).sort()[0] ?? base.createdAt,
    updatedAt: [base.updatedAt, incoming.updatedAt].filter(Boolean).sort().pop() ?? base.updatedAt,
  };
}

const byQuestion = (entry: JournalEntry | null) => new Map(
  (entry?.questionResponses ?? []).map((qr) => [qr.question, qr.response]),
);

/**
 * Merge this device's unsent entry with another device's copy of the same day.
 * `base` is the entry as both last agreed on it, or null when the day had none
 * or it is not known. An edit or deletion only one side made is kept, and
 * writing both sides added in one place stays from both, older copy first.
 */
export function mergeJournalEntryThreeWay(
  base: JournalEntry | null,
  local: JournalEntry,
  remote: JournalEntry,
): JournalEntry {
  const [older, newer] = [local, remote].sort(byUpdatedAtAscending);
  const mergeField = (was: string | undefined, first: string | undefined, second: string | undefined) => (
    mergeTextThreeWay(was ?? '', first ?? '', second ?? '')
  );

  const baseSoap = normalizeSoapResponses(base?.soapResponses);
  const olderSoap = normalizeSoapResponses(older.soapResponses);
  const newerSoap = normalizeSoapResponses(newer.soapResponses);
  const soapResponses = olderSoap || newerSoap ? { ...EMPTY_SOAP_RESPONSES } : undefined;
  if (soapResponses) {
    for (const field of SOAP_FIELDS) {
      soapResponses[field] = mergeField(baseSoap?.[field], olderSoap?.[field], newerSoap?.[field]);
    }
  }

  const baseAnswers = byQuestion(base);
  const olderAnswers = byQuestion(older);
  const newerAnswers = byQuestion(newer);
  const questionResponses = [...new Set([...olderAnswers.keys(), ...newerAnswers.keys()])].map((question) => ({
    question,
    response: mergeField(baseAnswers.get(question), olderAnswers.get(question), newerAnswers.get(question)),
  }));

  const basePrayers = new Map((base?.prayerRequests ?? []).map((prayer) => [prayer.id, prayer]));
  /** What only one side wrote is kept, and what both wrote stays from both. */
  const howOf = (first: PrayerRequest, second: PrayerRequest): How => {
    if (first.how === undefined || second.how === undefined) return laterHow(first, second);
    return { ...laterHow(first, second), how: mergeField((basePrayers.get(second.id) ?? basePrayers.get(first.id))?.how, first.how, second.how) };
  };

  return {
    ...remote,
    content: mergeField(base?.content, older.content, newer.content),
    journalMode: base && newer.journalMode === base.journalMode ? older.journalMode : newer.journalMode ?? older.journalMode,
    soapResponses,
    questionResponses,
    prayerRequests: mergePrayerRequests(older.prayerRequests, newer.prayerRequests, howOf),
    deeperQuestions: mergeStringList(older.deeperQuestions, newer.deeperQuestions),
    createdAt: [local.createdAt, remote.createdAt].filter(Boolean).sort()[0] ?? remote.createdAt,
    updatedAt: newer.updatedAt,
  };
}

const TEXT_FIELDS = ['content', 'soapResponses', 'questionResponses'] as const;

const isBlank = (text: string | undefined | null) => !(text ?? '').trim();

/**
 * True when `merged` differs from `own` only by filling what `own` holds
 * empty: its text, a SOAP field, an answer, or its prayer or prompt lists.
 */
export function onlyFillsEmptyFields(own: JournalEntry, merged: JournalEntry): boolean {
  if (merged.journalMode !== own.journalMode) return false;
  if ((merged.content ?? '') !== (own.content ?? '') && !isBlank(own.content)) return false;
  const ownSoap = normalizeSoapResponses(own.soapResponses);
  const mergedSoap = normalizeSoapResponses(merged.soapResponses);
  for (const field of SOAP_FIELDS) {
    if ((mergedSoap?.[field] ?? '') !== (ownSoap?.[field] ?? '') && !isBlank(ownSoap?.[field])) return false;
  }
  for (const answer of merged.questionResponses ?? []) {
    const ownAnswer = own.questionResponses?.find((qr) => qr.question === answer.question)?.response;
    if (answer.response !== (ownAnswer ?? '') && !isBlank(ownAnswer)) return false;
  }
  for (const [ownList, mergedList] of [
    [own.prayerRequests, merged.prayerRequests],
    [own.deeperQuestions, merged.deeperQuestions],
  ] as const) {
    if (ownList?.length && JSON.stringify(ownList) !== JSON.stringify(mergedList ?? [])) return false;
  }
  return true;
}

function addsNoTextTo(base: JournalEntry, incoming: JournalEntry): boolean {
  const merged = mergePair(base, incoming);
  return TEXT_FIELDS.every((field) => JSON.stringify(merged[field] ?? null) === JSON.stringify(base[field] ?? null));
}

/**
 * Collapse every (devotionalId, dayNumber) group to a single entry under the
 * canonical id. Entries fold oldest-first so surviving text reads in
 * chronological order, and nothing a user wrote is dropped. The order of each
 * day's first occurrence is preserved.
 */
export function mergeJournalEntryDuplicates(entries: JournalEntry[]): JournalEntry[] {
  const groups = new Map<string, JournalEntry[]>();
  for (const entry of entries) {
    if (!entry) continue;
    const key = dayKey(entry);
    const group = groups.get(key);
    if (group) group.push(entry);
    else groups.set(key, [entry]);
  }

  const merged: JournalEntry[] = [];
  for (const group of groups.values()) {
    const id = canonicalJournalEntryId(group[0].devotionalId, group[0].dayNumber);
    const ordered = [...group].sort(byUpdatedAtAscending);
    const [oldest, ...rest] = ordered;
    const folded = rest.reduce(mergePair, oldest);
    // A row whose text the day's entry already holds stays out of the text
    // fold: folding it with the other rows first could join texts the entry
    // holds apart, and the joined text would be added again. Every row still
    // counts for the newest mode and prayer state, the lists and the dates.
    const canonical = group.find((entry) => entry.id === id);
    const [firstText, ...restText] = canonical
      ? ordered.filter((entry) => entry === canonical || !addsNoTextTo(canonical, entry))
      : ordered;
    const text = restText.reduce(mergePair, firstText);
    merged.push({
      ...folded,
      id,
      content: text.content,
      soapResponses: text.soapResponses,
      questionResponses: text.questionResponses,
    });
  }
  return merged;
}
