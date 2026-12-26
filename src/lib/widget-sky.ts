import { getServerOwnedSeriesTotalDays } from './devotional-series-boundary';
import { getCurrentDevotional } from './home-devotional-state';
import { planSky, type SkyFigure } from './sky-figures';
import type { Devotional } from './store';
import { yourSky } from './your-sky';

/** A picture for a widget, which can't work one out itself. */
export interface WidgetPicture {
  /** x and y of each star in turn, in a box 100 wide and 70 high. */
  stars: number[];
  /** The two stars of each line in turn. */
  lines: number[];
}

export interface WidgetSky extends WidgetPicture {
  /** Whether the day of each star is read. */
  kept: boolean[];
  /** What the picture is. Empty until every day is read, so the widget can't tell too early. */
  name: string;
  reference: string;
  /** The pictures finished last. */
  past: (WidgetPicture & { name: string })[];
}

/** As many finished pictures as fit side by side on the full page. */
const PAST = 3;

function flatPicture(figure: SkyFigure, days: number): WidgetPicture {
  const { stars, lines } = planSky(figure, days);
  return {
    stars: stars.flatMap(({ x, y }) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]),
    lines: lines.flatMap(({ from, to }) => [from, to]),
  };
}

/** What the widget "Your sky" draws: the series the reader is in, and the pictures before it. */
export function widgetSky(devotionals: readonly Devotional[], currentDevotionalId: string | null | undefined): WidgetSky | null {
  const { drawn, drawing } = yourSky(devotionals, currentDevotionalId);
  const current = getCurrentDevotional(devotionals, currentDevotionalId);
  const whole = drawn.find(({ series }) => series.id === current?.id);
  const past = drawn
    .filter((picture) => picture !== whole)
    .slice(0, PAST)
    .map(({ series, figure }) => ({ ...flatPicture(figure, getServerOwnedSeriesTotalDays(series)), name: figure.name }));
  if (whole) {
    const days = getServerOwnedSeriesTotalDays(whole.series);
    return { ...flatPicture(whole.figure, days), kept: Array.from({ length: days }, () => true), name: whole.figure.name, reference: whole.figure.reference, past };
  }
  if (!drawing) return past.length > 0 ? { stars: [], lines: [], kept: [], name: '', reference: '', past } : null;
  return { ...flatPicture(drawing.figure, drawing.kept.length), kept: drawing.kept, name: '', reference: '', past };
}
