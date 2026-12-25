import { seriesReadingProgress } from './bookshelf';
import { getCurrentDevotional } from './home-devotional-state';
import { SKY_FIGURES, skyFigureFor, type SkyFigure } from './sky-figures';
import type { Devotional } from './store';

export interface DrawnPicture {
  series: Devotional;
  figure: SkyFigure;
}

export interface YourSky {
  /** One for each finished series, the last finished first. */
  drawn: DrawnPicture[];
  /** How many different pictures those are. Two series can draw the same one. */
  different: number;
  /** The series whose picture is still being drawn. */
  drawing: { series: Devotional; figure: SkyFigure; kept: boolean[]; read: number } | null;
}

const lastRead = (series: Devotional) =>
  Math.max(0, ...series.days.map((day) => Date.parse(day.readAt ?? '')).filter(Number.isFinite));

/** Everything the reader's days have drawn, and what they are drawing now. */
export function yourSky(devotionals: readonly Devotional[], currentDevotionalId: string | null | undefined): YourSky {
  const drawn = devotionals
    .filter((series) => seriesReadingProgress(series).complete)
    .sort((a, b) => lastRead(b) - lastRead(a))
    .map((series) => ({ series, figure: skyFigureFor(series.id, series.createdAt) }));
  const current = getCurrentDevotional(devotionals, currentDevotionalId);
  const progress = current ? seriesReadingProgress(current) : null;
  const read = new Set(current?.days.filter((day) => day.isRead).map((day) => day.dayNumber));
  return {
    drawn,
    different: new Set(drawn.map(({ figure }) => figure.key)).size,
    drawing: current && progress && !progress.complete && progress.total > 0
      ? {
        series: current,
        figure: skyFigureFor(current.id, current.createdAt),
        kept: Array.from({ length: progress.total }, (_, i) => read.has(i + 1)),
        read: progress.read,
      }
      : null,
  };
}

/** The line under the picture being drawn. It never says what the picture is. */
export function drawingLine(read: number, total: number): string {
  const left = total - read;
  if (read === 0) return `${total === 1 ? 'One day' : `${total} days`} will draw this one.`;
  return left === 1 ? 'One more day and you see what it is.' : `${read} of ${total} stars.\nThe last one shows what they draw.`;
}

/** What the page says of itself on You, or null before the first star. */
export function yourSkyLabel({ different, drawing }: YourSky): string | null {
  if (different > 0) return different === 1 ? 'One picture so far' : `${different} pictures so far`;
  if (!drawing || drawing.read === 0) return null;
  return `${drawing.read} of ${drawing.kept.length} stars in your first picture`;
}

/** How far through all the pictures there are. */
export function picturesLine(different: number): string {
  return different === SKY_FIGURES.length ? `All ${different} pictures are in your sky` : `${different} of ${SKY_FIGURES.length} pictures from scripture`;
}
