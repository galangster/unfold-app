import { FALLOFF } from '@/constants/light';
import { FIGURE, planSky, type SkyFigure, type SkyPlace } from './sky-figures';

/** What a plate is drawn with. On paper the light is ink, and only a little of it glows. */
export interface PlateInk {
  /** The lines. */
  line: string;
  /** The stars and the light around them. */
  light: string;
  paper: boolean;
}

type At = readonly [x: number, y: number];

const PAGES = 10;
const WRITTEN = 9;
const STEPS = 28;

const round = (n: number) => Math.round(n * 100) / 100;
const point = ([x, y]: At) => `${round(x)} ${round(y)}`;

/** A smooth line through all of these places. */
function flowing(places: readonly At[]): string {
  let path = `M${point(places[0])}`;
  for (let i = 0; i < places.length - 1; i += 1) {
    const [a, b, c, d] = [places[Math.max(0, i - 1)], places[i], places[i + 1], places[Math.min(places.length - 1, i + 2)]];
    path += `C${point([b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6])} ${point([c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6])} ${point(c)}`;
  }
  return path;
}

/** The same series has the same quiet stars around it each time. */
function chance(seed: string) {
  let at = 2166136261;
  for (let i = 0; i < seed.length; i += 1) at = Math.imul(at ^ seed.charCodeAt(i), 16777619);
  return () => {
    at = Math.imul(at ^ (at >>> 15), 2246822519) + 0x6d2b79f5;
    return ((at ^ (at >>> 13)) >>> 0) / 4294967296;
  };
}

/** How high a page stands over the feet of the book, from the fold (0) to its edge (1). */
const swell = (u: number) => {
  'worklet';
  return Math.sin(Math.PI * u ** 0.58) * (1 - 0.3 * u) + 0.1 * u;
};
/** A page narrows toward its head, and rises a little less there. */
const HEAD = { narrows: 0.13, falls: 0.12 };
const DEPTH = 0.36;
const RISE = 0.2;

export interface PlateBox {
  width: number;
  /** Where the middle of the picture stands, and how wide it is. */
  figure: { x: number; y: number; width: number };
  /** The fold of the book at its feet, and how wide one page is. */
  book: { x: number; y: number; page: number };
}

/** The drawing on a page this wide, no taller than `tallest`: the picture over the book, with room between for the lines. */
export function plateBox(width: number, tallest: number): { box: PlateBox; height: number } {
  const height = Math.round(Math.min(tallest, width * 1.12));
  const wide = Math.min(width, height / 1.0);
  const page = wide * 0.35;
  return {
    height,
    box: {
      width,
      figure: { x: width / 2, y: height * 0.3, width: Math.min(wide * 0.62, (height * 0.44) / 0.7) },
      book: { x: width / 2, y: height - page * 0.2, page },
    },
  };
}

/** Where a place in the figure's own box falls on the plate. */
export function platePlace({ figure }: PlateBox) {
  const scale = figure.width / FIGURE.width;
  const left = figure.x - figure.width / 2;
  const top = figure.y - (FIGURE.height * scale) / 2;
  return ({ x, y }: SkyPlace): SkyPlace => ({ x: left + x * scale, y: top + y * scale });
}

/**
 * A place on a leaf that is being turned, from the fold (`u` 0) to its edge (1).
 * It lies on the right page at `turn` 0 and on the left one at 1, and bends on the way over.
 */
export function leafAt(book: PlateBox['book'], u: number, deep: number, turn: number): SkyPlace {
  'worklet';
  const over = Math.sin(Math.PI * turn);
  // The edge is lifted first and the rest of the leaf follows it.
  const angle = Math.PI * turn - over * 0.62 * (1 - u) * (1 - turn * 0.6);
  const far = u * book.page * (1 - deep * HEAD.narrows);
  const lies = Math.abs(Math.cos(Math.PI * turn));
  return {
    x: book.x + Math.cos(angle) * far,
    y: book.y - deep * book.page * DEPTH - swell(u) * book.page * RISE * (1 - deep * HEAD.falls) * lies - Math.max(0, Math.sin(angle)) * far * 0.58,
  };
}

/** One line of the drawing. `much` is how strong it is, before the ink's own strength. */
interface PlateLine { path: string; much: number; thick: number }

export interface SeriesPlate {
  /** The open book, and the line around each of its pages. */
  book: PlateLine[];
  /** A line from the fold to its star for every day that was read, from left to right. */
  days: { path: string; day: number }[];
  dayThick: number;
  /** Every day's star, the first day first, with the days still to come. */
  stars: { x: number; y: number; lit: boolean }[];
  dot: number;
  /** The lines between the stars. Until the picture is whole they only join days that were read. */
  outline: string;
  outlineThick: number;
  dust: { x: number; y: number; r: number; much: number }[];
  /** Where the light lies: behind the picture, and over the fold. */
  pools: { x: number; y: number; rx: number; ry: number; much: number }[];
  /** The lines of the days are strongest at the first of these heights, and quietest between the two. */
  climb: { from: number; to: number };
  /** The pages are strongest at the fold, and go quiet toward these edges. */
  across: { from: number; to: number };
}

/** How the line of a day goes quiet on its way, from the fold to the top of the picture. */
export const DAY_FADE = [[0, 0], [0.05, 0.95], [0.2, 0.5], [0.5, 0.2], [0.8, 0.26], [1, 0.36]] as const;
/** The same across the pages, from one edge to the other. */
export const PAGE_FADE = [[0, 0.5], [0.3, 0.85], [0.5, 1], [0.7, 0.85], [1, 0.5]] as const;
/** How strong the light around things is, on a dark page and on paper. */
export const plateGlow = ({ paper }: Pick<PlateInk, 'paper'>) => (paper ? 0.34 : 1);
export const STAR_GLOW = { reach: 6, much: 0.55 };

/**
 * A series as one drawing: an open book, one line of light for each day that
 * leaves its fold, and the star that day became, in the picture they drew
 * together. The page, the shared picture and the printed book all show this
 * same drawing. `kept` says which days were read; the picture itself is only
 * drawn once every one of them is there.
 */
export function seriesPlate({ seed, figure, kept, box, dust = 90 }: {
  /** Scatters the quiet stars around it, the same way every time. */
  seed: string;
  figure: SkyFigure;
  kept: readonly boolean[];
  box: PlateBox;
  dust?: number;
}): SeriesPlate {
  const { width, book } = box;
  const whole = kept.length > 0 && kept.every(Boolean);
  const at = platePlace(box);
  const place = (spot: SkyPlace): At => { const { x, y } = at(spot); return [x, y]; };
  const plan = planSky(figure, kept.length);
  const stars = plan.stars.map(place);
  const unit = book.page / 190;
  const random = chance(seed);

  // The pages, seen a little from above: `deep` goes from the foot of a page (0) to its head (1).
  const depth = book.page * DEPTH;
  const fold = (deep: number) => book.y - deep * depth;
  const page = (side: 1 | -1, deep: number, under = 0): string => flowing(Array.from({ length: STEPS + 1 }, (_, step) => {
    const u = step / STEPS;
    return [
      book.x + side * u * book.page * (1 - deep * HEAD.narrows) * (1 + under * 0.007),
      fold(deep) - swell(u) * book.page * RISE * (1 - deep * HEAD.falls) + under * unit * 2.6 * Math.min(1, u * 3) ** 0.8,
    ] as const;
  }));
  const lines: PlateLine[] = [];
  const draw = (path: string, much: number, thick: number) => lines.push({ path, much, thick: thick * unit });
  for (const side of [1, -1] as const) {
    for (let under = 1; under <= PAGES; under += 1) draw(page(side, 0, under), 0.62 - under * 0.045, 0.6);
    draw(page(side, 0), 1, 1.1);
    draw(page(side, 1), 0.7, 0.8);
    for (let row = 1; row <= WRITTEN; row += 1) draw(page(side, row / (WRITTEN + 1)), 0.2, 0.55);
    const edge = (deep: number): At => [book.x + side * book.page * (1 - deep * HEAD.narrows), fold(deep) - swell(1) * book.page * RISE * (1 - deep * HEAD.falls)];
    draw(flowing([edge(0), edge(0.5), edge(1)]), 0.9, 0.8);
  }

  // Each day leaves the fold and climbs to its own star. The outer ones leave nearer the reader, so they never cross.
  const order = stars.map((_, day) => day).sort((a, b) => stars[a][0] - stars[b][0]);
  const days = order.flatMap((day, at) => {
    if (!kept[day]) return [];
    const [x, y] = stars[day];
    const across = order.length > 1 ? (at / (order.length - 1) - 0.5) * 2 : 0;
    const from: At = [book.x + across * 4 * unit, fold(0.62 - Math.abs(across) * 0.42)];
    const climb = from[1] - y;
    return [{
      day,
      path: `M${point(from)}C${point([book.x + across * 16 * unit, from[1] - climb * 0.46])} ${point([x + (book.x - x) * 0.1, y + climb * 0.5])} ${point([x, y])}`,
    }];
  });

  return {
    book: lines,
    days,
    dayThick: 0.75 * unit,
    stars: stars.map(([x, y], day) => ({ x, y, lit: kept[day] })),
    dot: Math.max(1.6, Math.min(3.4, 26 / Math.sqrt(kept.length) / 3)) * unit,
    outline: whole
      ? figure.lines.map(([a, b]) => `M${point(place({ x: figure.points[a][0], y: figure.points[a][1] }))}L${point(place({ x: figure.points[b][0], y: figure.points[b][1] }))}`).join('')
      : plan.lines.filter(({ from, to }) => kept[from] && kept[to]).map(({ from, to }) => `M${point(stars[from])}L${point(stars[to])}`).join(''),
    outlineThick: 1.15 * unit,
    dust: Array.from({ length: dust }, () => ({
      x: random() * width,
      y: random() ** 1.25 * (book.y - book.page * 0.42),
      r: (0.45 + random() ** 3 * 1.05) * Math.max(0.8, unit),
      much: 0.16 + random() * 0.44,
    })),
    pools: [
      { x: box.figure.x, y: box.figure.y, rx: box.figure.width * 0.85, ry: box.figure.width * 0.7, much: 0.2 },
      { x: book.x, y: fold(0.5) - book.page * 0.12, rx: book.page * 1.05, ry: book.page * 0.62, much: 0.5 },
    ],
    climb: { from: book.y, to: at({ x: 0, y: 0 }).y },
    across: { from: book.x - book.page, to: book.x + book.page },
  };
}

/** The drawing as the inside of an SVG, for paper. `id` tells one on a page from another. */
export function plateSvg(plate: SeriesPlate, ink: PlateInk, id: string): string {
  const name = `plate-${id.replace(/[^a-zA-Z0-9]/g, '')}`;
  const glow = plateGlow(ink);
  const stops = (fade: readonly (readonly [number, number])[], much = 1, color = ink.light) =>
    fade.map(([at, share]) => `<stop offset="${at}" stop-color="${color}" stop-opacity="${round(share * much)}"/>`).join('');
  const lit = plate.stars.filter((star) => star.lit);
  const circles = (r: number, fill: string) => lit.map(({ x, y }) => `<circle cx="${round(x)}" cy="${round(y)}" r="${round(r)}" fill="${fill}"/>`).join('');
  return [
    '<defs>',
    `<radialGradient id="${name}-star">${stops(FALLOFF, STAR_GLOW.much * glow)}</radialGradient>`,
    plate.pools.map(({ much }, at) => `<radialGradient id="${name}-pool${at}">${stops(FALLOFF, much * glow)}</radialGradient>`).join(''),
    `<linearGradient id="${name}-day" gradientUnits="userSpaceOnUse" x1="0" y1="${round(plate.climb.from)}" x2="0" y2="${round(plate.climb.to)}">${stops(DAY_FADE)}</linearGradient>`,
    `<linearGradient id="${name}-page" gradientUnits="userSpaceOnUse" x1="${round(plate.across.from)}" y1="0" x2="${round(plate.across.to)}" y2="0">${stops(PAGE_FADE, 1, ink.line)}</linearGradient>`,
    '</defs>',
    plate.dust.map(({ x, y, r, much }) => `<circle cx="${round(x)}" cy="${round(y)}" r="${round(r)}" fill="${ink.light}" fill-opacity="${round(much)}"/>`).join(''),
    plate.pools.map(({ x, y, rx, ry }, at) => `<ellipse cx="${round(x)}" cy="${round(y)}" rx="${round(rx)}" ry="${round(ry)}" fill="url(#${name}-pool${at})"/>`).join(''),
    '<g fill="none" stroke-linecap="round">',
    plate.book.map(({ path, much, thick }) => `<path d="${path}" stroke="url(#${name}-page)" stroke-opacity="${round(much)}" stroke-width="${round(thick)}"/>`).join(''),
    plate.days.map(({ path }) => `<path d="${path}" stroke="url(#${name}-day)" stroke-width="${round(plate.dayThick)}"/>`).join(''),
    circles(plate.dot * STAR_GLOW.reach, `url(#${name}-star)`),
    `<path d="${plate.outline}" stroke="${ink.light}" stroke-width="${round(plate.outlineThick)}"/>`,
    '</g>',
    circles(plate.dot, ink.light),
  ].join('');
}
