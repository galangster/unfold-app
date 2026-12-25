/** Series, days and what the readings are about. */
import { captureSyncSession } from '@/lib/sync-session-fence';
import { getTodayReaderDayNumber } from '@/lib/devotional-day-access';
import { isDevotionalArchived } from '@/lib/devotional-lifecycle';
import { isProgressiveSeriesCandidate } from '@/lib/devotional-active-selection';
import { createPausedSeriesResume } from '@/lib/paused-series-resume';
import { canSaveLifeContext } from '@/lib/life-context';
import { selectRenderableDevotionalDay } from '@/lib/devotional-canonical-days';
import { keptPagesLine } from '@/lib/kept-journal-pages';
import { useUnfoldStore, type Devotional } from '@/lib/store';
import type { ActionContext, ActionOption, ActionOutcome, CompanionActionDefinition } from './types';
import { tidy } from './values';

const TODAY = { pathname: '/(tabs)/(today)' };
const LIBRARY = { pathname: '/(tabs)/(you)/past-devotionals' };
/** More choices than this belong on their own page. */
const MOST_CHOICES = 4;

const state = () => useUnfoldStore.getState();
export const quoted = (title: string) => `“${title.trim()}”`;

export function currentSeries(): Devotional | undefined {
  const { devotionals, currentDevotionalId } = state();
  return devotionals.find((series) => series.id === currentDevotionalId);
}

const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9 ]+/g, '').replace(/\s+/g, ' ').trim();

function findSeries(among: readonly Devotional[], name: unknown): Devotional | undefined {
  const said = plain(String(name ?? ''));
  if (!said) return undefined;
  return among.find((series) => plain(series.title) === said)
    ?? among.find((series) => plain(series.title).includes(said) || said.includes(plain(series.title)));
}

const isPaused = (series: Devotional) => isDevotionalArchived(series)
  && isProgressiveSeriesCandidate(series)
  && series.days.filter((day) => day.isRead).length < series.totalDays;

const seriesOption = (id: string, label?: string) => (series: Devotional): ActionOption => ({
  label: label ?? series.title,
  call: { id, args: { series: series.id } },
});

const noSeries = (): ActionOutcome => ({
  state: 'offered',
  text: 'There’s no series on Today right now. Shall we start one?',
  title: 'Start a series',
  options: [{ label: 'Start one', call: { id: 'series.new' } }],
  keep: 'Not now',
});

/** The topic last asked for here, so a second wish takes its place instead of joining it. */
let askedTopic = '';

function startSeries(topic: string, context: ActionContext): ActionOutcome {
  if (!context.gate()) return { state: 'dismissed', text: 'New series are part of Premium.', title: 'New series' };
  let kept = false;
  if (topic) {
    const waiting = (state().newSeriesLifeDraft ?? '').trim();
    const own = askedTopic && waiting.endsWith(askedTopic) ? waiting.slice(0, -askedTopic.length).trim() : waiting;
    const draft = own ? `${own}\n\n${topic}` : topic;
    kept = canSaveLifeContext(draft);
    if (kept) {
      state().setNewSeriesLifeDraft(draft);
      askedTopic = topic;
    }
  }
  context.startNewSeries();
  return {
    state: 'opened',
    text: kept ? 'I’ve kept that for the start. Let’s shape it together.' : 'Let’s find what’s next for you.',
    title: 'New series',
    detail: topic || undefined,
    form: 'sprout',
    mood: 'wonder',
  };
}

export const READING_ACTIONS: CompanionActionDefinition[] = [
  {
    id: 'reading.open',
    group: 'readings',
    icon: 'book',
    title: 'Open today’s reading',
    example: 'Open today’s reading',
    run: (_args, { now }) => {
      const series = currentSeries();
      if (!series) return noSeries();
      const dayNumber = getTodayReaderDayNumber(series, now);
      const ready = selectRenderableDevotionalDay(series, dayNumber);
      if (ready.status !== 'ready') {
        return {
          state: 'opened', go: true, text: 'Your next day is on its way. It will be on Today.',
          title: `Day ${dayNumber}`, open: { label: 'Go to Today', href: TODAY }, form: 'sun',
        };
      }
      return {
        state: 'opened', go: true, text: ready.day.isRead ? 'You’ve read this one today. Here it is again.' : 'Here it is.',
        title: ready.day.title, detail: `Day ${dayNumber} of ${series.totalDays}`,
        open: { label: 'Open', href: { pathname: '/(tabs)/(today)/reading', params: { devotionalId: series.id, dayNumber: String(dayNumber) } } },
        form: 'book',
      };
    },
  },
  {
    id: 'reading.day',
    group: 'readings',
    icon: 'book',
    title: 'Go back to a day',
    example: 'Open day 2',
    run: ({ day }, { now }) => {
      const series = currentSeries();
      if (!series) return noSeries();
      const said = String(day ?? '').match(/\d+/);
      if (!said) {
        return {
          state: 'asking', ask: 'day', text: 'Which day?', title: series.title, detail: `You’re on day ${getTodayReaderDayNumber(series, now)} of ${series.totalDays}`,
          keep: 'Never mind', mood: 'listening',
        };
      }
      const dayNumber = Number(said[0]);
      const today = getTodayReaderDayNumber(series, now);
      const ready = selectRenderableDevotionalDay(series, dayNumber);
      if (dayNumber > today || ready.status !== 'ready') {
        return {
          state: 'opened', title: series.title, detail: `You’re on day ${today} of ${series.totalDays}`,
          text: dayNumber > series.totalDays ? `This series has ${series.totalDays} days.` : `Day ${dayNumber} opens when you reach it.`,
          open: { label: 'Go to Today', href: TODAY },
        };
      }
      return {
        state: 'opened', go: true, text: `Back to day ${dayNumber}.`, title: ready.day.title, detail: `Day ${dayNumber} of ${series.totalDays}`,
        open: { label: 'Open', href: { pathname: '/(tabs)/(today)/reading', params: { devotionalId: series.id, dayNumber: String(dayNumber) } } },
        form: 'book',
      };
    },
  },
  {
    id: 'series.new',
    member: true,
    group: 'readings',
    icon: 'plus',
    title: 'Start a new series',
    example: 'Start a new series about patience',
    run: ({ topic }, context) => startSeries(typeof topic === 'string' ? tidy(topic) : '', context),
  },
  {
    id: 'series.redirect',
    group: 'readings',
    icon: 'compass',
    title: 'Take my readings another way',
    example: 'Take my devotional in a different direction',
    run: ({ topic, way }, context) => {
      const wish = typeof topic === 'string' ? tidy(topic) : '';
      const series = currentSeries();
      if (!series) return startSeries(wish, context);
      if (way === 'steer') {
        if (!wish) {
          return {
            state: 'asking', ask: 'topic', text: 'What should the days ahead be about?', title: 'A new direction',
            detail: 'Tell me in your own words', keep: 'Never mind', mood: 'listening',
          };
        }
        const before = state().user?.currentSituation ?? '';
        const next = before.trim() ? `${before.trimEnd()}\n\n${wish}` : wish;
        if (!canSaveLifeContext(next)) {
          return {
            state: 'opened', go: true, title: 'What’s going on', text: 'You’ve told me a lot already. Let’s tidy it together.',
            open: { label: 'Open', href: { pathname: '/life-update' } },
          };
        }
        state().updateUser({ currentSituation: next });
        return {
          state: 'done', title: 'A new direction', detail: wish,
          text: `Got it. The days of ${quoted(series.title)} that aren’t written yet will turn that way.`,
          undo: { id: 'life.restore', args: { added: next.slice(before.length) } }, form: 'sprout', reaction: 'nod',
        };
      }
      return {
        state: 'offered',
        text: `I can turn the days ahead in ${quoted(series.title)}, or start something new. Which feels right?`,
        title: 'A new direction',
        detail: wish || undefined,
        options: [
          { label: 'Turn the days ahead', call: { id: 'series.redirect', args: { way: 'steer', ...(wish ? { topic: wish } : {}) } } },
          { label: 'Start a new series', call: { id: 'series.new', args: wish ? { topic: wish } : {} } },
        ],
        keep: 'Leave it as it is',
        // Naming where to go is an answer too.
        ask: 'topic',
        mood: 'wonder',
      };
    },
  },
  {
    id: 'series.pause',
    group: 'readings',
    icon: 'pause',
    title: 'Cancel or pause my series',
    example: 'Cancel my series',
    run: ({ confirmed, series: asked }) => {
      const series = currentSeries();
      if (!series) return noSeries();
      if (asked && asked !== series.id) return { state: 'dismissed', text: 'That one isn’t on Today any more, so nothing changed.', title: series.title };
      if (!confirmed) {
        return {
          state: 'offered',
          text: `Stop ${quoted(series.title)} here? Everything you’ve read and written stays, and you can come back to it.`,
          title: series.title,
          detail: `Day ${series.currentDay} of ${series.totalDays}`,
          options: [{ label: 'Stop this series', call: { id: 'series.pause', args: { confirmed: true, series: series.id } } }],
          keep: 'Keep going',
          mood: 'tender',
        };
      }
      // `archiveCurrentDevotional` waits for a new series to take its place. This one ends now.
      state().archiveReplacedDevotional(series.id);
      return {
        state: 'done', text: `It’s stopped. ${quoted(series.title)} is in your library whenever you want it.`,
        title: series.title, detail: 'Paused',
        undo: { id: 'series.resume', args: { series: series.id } },
        open: { label: 'Start a new one', href: { pathname: 'action:series.new' } },
        reaction: 'letGo', mood: 'tender',
      };
    },
  },
  {
    id: 'series.resume',
    group: 'readings',
    icon: 'play',
    title: 'Pick a paused series back up',
    example: 'Resume my last series',
    run: async ({ series: wanted, confirmed }, { isCurrent }) => {
      const { devotionals, currentDevotionalId } = state();
      const paused = devotionals.filter(isPaused)
        .sort((a, b) => (b.archivedAt ?? '').localeCompare(a.archivedAt ?? ''));
      const chosen = devotionals.find((series) => series.id === wanted) ?? findSeries(paused, wanted)
        // A name that matches none of them is asked about, not guessed at.
        ?? (paused.length === 1 && !wanted ? paused[0] : undefined);
      if (!chosen) {
        if (paused.length === 0) {
          return {
            state: 'opened', text: 'Nothing is paused. Your finished series are in your library.', title: 'Your devotionals',
            open: { label: 'Open', href: LIBRARY },
          };
        }
        return {
          state: 'offered', text: 'Which one shall we pick back up?', title: 'Paused series',
          options: paused.slice(0, MOST_CHOICES).map(seriesOption('series.resume')), keep: 'Not now', mood: 'wonder',
        };
      }
      if (chosen.id === currentDevotionalId) {
        return { state: 'done', text: 'That one is already on Today.', title: chosen.title, open: { label: 'Go to Today', href: TODAY } };
      }
      const current = currentSeries();
      if (current && !confirmed) {
        return {
          state: 'offered', title: chosen.title, detail: `Day ${chosen.currentDay} of ${chosen.totalDays}`,
          text: `Bring back ${quoted(chosen.title)}? ${quoted(current.title)} pauses, and you can come back to it.`,
          options: [{ label: 'Bring it back', call: { id: 'series.resume', args: { series: chosen.id, confirmed: true } } }], keep: 'Stay here', mood: 'wonder',
        };
      }
      try {
        await createPausedSeriesResume({
          devotionalId: chosen.id,
          expectedActiveId: currentDevotionalId,
          session: captureSyncSession(),
          isViewCurrent: isCurrent,
        }).run();
      } catch {
        return {
          state: 'failed', text: 'I couldn’t bring it back just now. Your place is safe. Try again when you’re online.',
          title: chosen.title, options: [{ label: 'Try again', call: { id: 'series.resume', args: { series: chosen.id, confirmed: true } } }], mood: 'tender',
        };
      }
      return {
        state: 'done', text: `Welcome back to ${quoted(chosen.title)}.`, title: chosen.title,
        detail: `Day ${chosen.currentDay} of ${chosen.totalDays}`, open: { label: 'Go to Today', href: TODAY }, form: 'sprout', reaction: 'cheer',
        ...(current ? { undo: { id: 'series.resume', args: { series: current.id, confirmed: true } } } : {}),
      };
    },
  },
  {
    id: 'series.delete',
    group: 'readings',
    icon: 'trash',
    title: 'Delete a series',
    example: 'Delete a series',
    run: ({ series: wanted, confirmed }) => {
      const { devotionals, currentDevotionalId, journalEntries, removeDevotional } = state();
      const chosen = devotionals.find((series) => series.id === wanted) ?? findSeries(devotionals, wanted)
        ?? (wanted === 'current' ? currentSeries() : undefined);
      if (!chosen) {
        if (devotionals.length === 0) return noSeries();
        if (devotionals.length > MOST_CHOICES) {
          return {
            state: 'opened', go: true, text: 'Here are all of them. Hold one, or tap its menu, to delete it.', title: 'Your devotionals',
            open: { label: 'Open', href: LIBRARY },
          };
        }
        return {
          state: 'offered', text: 'Which one?', title: 'Delete a series',
          options: devotionals.map(seriesOption('series.delete')), keep: 'Never mind',
        };
      }
      if (!confirmed) {
        return {
          state: 'offered',
          text: [
            `Delete ${quoted(chosen.title)}? Its readings, check-ins, highlights and bookmarks go with it. This can’t be undone.`,
            keptPagesLine(journalEntries, chosen.id),
          ].filter(Boolean).join(' '),
          title: chosen.title,
          detail: chosen.id === currentDevotionalId ? 'Your current series' : undefined,
          options: [
            { label: 'Delete it', call: { id: 'series.delete', args: { series: chosen.id, confirmed: true } }, destructive: true },
            ...(chosen.id === currentDevotionalId ? [{ label: 'Just stop it', call: { id: 'series.pause', args: { confirmed: true, series: chosen.id } } }] : []),
          ],
          keep: 'Keep it',
          mood: 'tender',
        };
      }
      removeDevotional(chosen.id);
      return { state: 'done', text: `${quoted(chosen.title)} is gone.`, title: chosen.title, detail: 'Deleted', reaction: 'letGo' };
    },
  },
  {
    id: 'series.library',
    group: 'readings',
    icon: 'book',
    title: 'See all my devotionals',
    example: 'Show my past devotionals',
    run: () => ({
      state: 'opened', go: true, text: 'Everything you’ve read, on one shelf.', title: 'Your devotionals',
      open: { label: 'Open', href: LIBRARY }, form: 'book',
    }),
  },
  {
    id: 'life.update',
    group: 'readings',
    icon: 'pencil',
    title: 'Tell it what’s going on',
    example: 'Update what’s going on in my life',
    run: () => ({
      state: 'opened', go: true, text: 'Tell me. It shapes the days that aren’t written yet.', title: 'What’s going on',
      open: { label: 'Open', href: { pathname: '/life-update' } }, mood: 'listening',
    }),
  },
  {
    id: 'life.restore',
    group: 'readings',
    icon: 'pencil',
    title: 'Put the last life update back',
    example: '',
    internal: true,
    run: ({ added }) => {
      const now = state().user?.currentSituation ?? '';
      const own = String(added ?? '');
      if (!own || !now.endsWith(own)) {
        return { state: 'failed', text: 'You’ve changed it since, so I left it alone.', title: 'A new direction' };
      }
      state().updateUser({ currentSituation: now.slice(0, -own.length) });
      return { state: 'done', text: 'It’s back the way it was.', title: 'A new direction' };
    },
  },
];
