import { seriesReadingProgress } from './bookshelf';
import { finishedSeriesSummary } from './finished-series';
import { skyFigureFor, type SkyFigure } from './sky-figures';
import type { Devotional } from './store';

export interface LibrarySeries {
  series: Devotional;
  figure: SkyFigure;
  /** One for each day, the first day first. */
  kept: boolean[];
  read: number;
  complete: boolean;
  current: boolean;
  /** What the days drew, once every one of them is read. */
  drew: string | null;
  /** How far it has been read, or when it ended. */
  state: string;
}

/** A series as the library shows it, in its sky and in its list. */
export function librarySeries(series: Devotional, currentDevotionalId: string | null | undefined): LibrarySeries {
  const { read, total, complete } = seriesReadingProgress(series);
  const days = new Set(series.days.filter((day) => day.isRead).map((day) => day.dayNumber));
  const figure = skyFigureFor(series.id, series.createdAt);
  const current = !complete && series.id === currentDevotionalId;
  const far = `${read} of ${total} ${total === 1 ? 'day' : 'days'}`;
  return {
    series,
    figure,
    kept: Array.from({ length: total }, (_, day) => days.has(day + 1)),
    read,
    complete,
    current,
    drew: complete ? figure.name[0].toUpperCase() + figure.name.slice(1) : null,
    state: complete ? finishedSeriesSummary(series, { highlights: [], bookmarks: [], journalEntries: [] }).finished : `${current ? 'Reading now' : 'Paused'} · ${far}`,
  };
}

export interface SkySpot { x: number; y: number; width: number }

/** The sky's own measures: how tall it is, how wide a picture is, and how far one stands from the next. */
export function librarySkyGeometry(width: number, room: number) {
  const height = Math.round(Math.max(330, Math.min(room * 0.56, 480)));
  const picture = Math.round(Math.min(196, Math.max(136, height * 0.385)));
  const step = Math.round(picture * 0.56);
  const lead = Math.max(4, Math.round(Math.min(width * 0.03, 32)));
  return {
    height,
    picture,
    /** One high, one low, and none quite level with the last. */
    spot: (index: number): SkySpot => ({
      x: lead + index * step,
      y: (index % 2 ? height * 0.5 : height * 0.02) + [6, 0, 20, 12, 0, 8][index % 6],
      width: picture,
    }),
    /** How far it goes, with room past the last one. */
    reach: (count: number) => (count ? lead * 2 + (count - 1) * step + picture : width),
    step,
  };
}
