import { ACCENT_THEMES, DarkColors, LightColors } from '@/constants/colors';
import { WebFontStack } from '@/constants/fonts';
import type { BibleTranslation } from './bible-db';
import { TRANSLATION_NOTICES } from './bible-translations';
import { DISPLAY_SERIF_WOFF2_BASE64 } from './display-font-base64';
import { finishedSeriesSummary } from './finished-series';
import { readingWrapCSS, wrapEnding } from './good-rag';
import { librarySeries } from './library-sky';
import { isBlank, noteText } from './note-html';
import { howAnswered } from './prayers';
import { pdfCoverSubtitle } from './series-length-copy';
import { plateBox, plateSvg, seriesPlate } from './series-plate';
import { FIGURE, planSky } from './sky-figures';
import { smartQuotes } from './smart-quotes';
import type { Devotional, JournalEntry } from './store';
import { isStructuredWordStudy, normalizeWordStudy } from './word-study';

export type BookEntry = Pick<JournalEntry, 'dayNumber' | 'content' | 'questionResponses' | 'soapResponses' | 'prayerRequests'>;

export interface SeriesBookOptions {
  accentColor?: string;
  /** What the reader wrote during the series. */
  journalEntries?: readonly BookEntry[];
  checkIns?: readonly { dayNumber: number; moodLabel: string }[];
  /** The words of the passage behind the picture the days drew. */
  pictureWords?: string | null;
}

/** A letter page, in points. Everything in the book is measured against its width. */
export const BOOK_PAGE = { width: 612, height: 792 };
/**
 * Pages are drawn a hair short. A page that comes out even a fraction taller
 * than its paper would push an empty one out behind it.
 */
const SHORT = 0.4;

const escape = (text: string | null | undefined) => (text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
/** Words that already hold quotes, within quotes. */
const quoted = (text: string) => `“${text.replace(/“/g, '‘').replace(/”/g, '’')}”`;
const words = (text: string) => wrapEnding(escape(text));
/** Long passages are set smaller and from the left, as a page of a Bible is. */
const LONG_PASSAGE = 420;
const u = (points: number) => `calc(${points} * var(--u))`;
const paragraphs = (text: string, name: string, first = name) => text.split(/\n+/).filter((line) => line.trim()).map((line, at) => `<p class="${at ? name : first} split">${words(line.trim())}</p>`).join('');

/** Paper needs the darker partner of an accent and the night cover the brighter one. */
function accents(color?: string): { paper: string; night: string } {
  const theme = ACCENT_THEMES.find(({ dark, light }) => dark === color || light === color);
  if (theme) return { paper: theme.light, night: theme.dark };
  return { paper: LightColors.accent, night: DarkColors.accent };
}

const longDate = (iso?: string) => {
  const time = Date.parse(iso ?? '');
  return Number.isFinite(time) ? new Date(time).toLocaleDateString(undefined, { month: 'long', day: 'numeric' }) : null;
};

/** The words on a page are this wide, and so is each drawing over them. */
const LEAF = 428;
const n = (value: number) => Math.round(value * 100) / 100;

interface Spot { x: number; y: number }

/** How far a place is from a line between two others. */
function fromLine(p: Spot, [a, b]: readonly [Spot, Spot]) {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const along = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - dx * along, p.y - a.y - dy * along);
}

/** Where the number of a star stands: beside it, on the side with the most room. */
function beside(star: Spot, segments: readonly (readonly [Spot, Spot])[], stars: readonly Spot[]): Spot {
  const spots = Array.from({ length: 16 }, (_, turn) => ({ x: star.x + Math.cos((turn * Math.PI) / 8) * 11, y: star.y + Math.sin((turn * Math.PI) / 8) * 11 }));
  const room = (spot: Spot) => Math.min(99, ...segments.map((line) => fromLine(spot, line)), ...stars.map(({ x, y }) => Math.hypot(spot.x - x, spot.y - y)));
  return spots.reduce((best, spot) => (room(spot) > room(best) + 0.01 ? spot : best));
}

/** The stars of a series on paper, `wide` across and in the middle, with room for a line to leave them at the foot. */
function paperSky(series: ReturnType<typeof librarySeries>, wide: number, until: number) {
  const { stars, lines } = planSky(series.figure, series.kept.length);
  const scale = wide / FIGURE.width;
  const at = stars.map(({ x, y }) => ({ x: n((LEAF - wide) / 2 + x * scale), y: n(12 + y * scale) }));
  const out = series.kept.map((kept, day) => kept && day < until);
  /** Joined as far as the days had come. */
  const segments = (series.complete && until >= at.length
    ? series.figure.lines.map(([from, to]) => [series.figure.points[from], series.figure.points[to]].map(([x, y]) => ({ x: n((LEAF - wide) / 2 + x * scale), y: n(12 + y * scale) })))
    : lines.filter(({ from, to }) => out[from] && out[to]).map(({ from, to }) => [at[from], at[to]])) as [Spot, Spot][];
  return {
    at,
    out,
    segments,
    joined: segments.map(([from, to]) => `M${from.x} ${from.y}L${to.x} ${to.y}`).join(''),
  };
}

/** The picture as it stood on one day. That day's own star is lit, and a line comes down from it to the day's name. */
function dayPicture(series: ReturnType<typeof librarySeries>, day: number, ink: string): string {
  const { at, out, joined } = paperSky(series, 220, day);
  const star = at[day - 1];
  if (!star) return '';
  const foot = 190;
  const lit = out[day - 1];
  return `<svg class="day-picture" viewBox="0 0 ${LEAF} ${foot}" aria-hidden="true">
    <defs>
      <radialGradient id="day-${day}"><stop offset="0" stop-color="${ink}" stop-opacity="0.42"/><stop offset="0.4" stop-color="${ink}" stop-opacity="0.14"/><stop offset="1" stop-color="${ink}" stop-opacity="0"/></radialGradient>
      <linearGradient id="fall-${day}" gradientUnits="userSpaceOnUse" x1="0" y1="${star.y}" x2="0" y2="${foot}"><stop offset="0" stop-color="${ink}" stop-opacity="0.8"/><stop offset="1" stop-color="${ink}" stop-opacity="0.25"/></linearGradient>
    </defs>
    <path d="M${star.x} ${star.y}C${star.x} ${n(star.y + (foot - star.y) * 0.55)} ${LEAF / 2} ${n(foot - (foot - star.y) * 0.5)} ${LEAF / 2} ${foot}" fill="none" stroke="url(#fall-${day})" stroke-width="0.7"/>
    ${joined ? `<path d="${joined}" fill="none" stroke="${ink}" stroke-opacity="0.5" stroke-width="0.8" stroke-linecap="round"/>` : ''}
    ${at.map(({ x, y }, one) => (one === day - 1 ? '' : `<circle cx="${x}" cy="${y}" r="${out[one] ? 2 : 1.1}" fill="${ink}" fill-opacity="${out[one] ? 0.85 : 0.3}"/>`)).join('')}
    ${lit ? `<circle cx="${star.x}" cy="${star.y}" r="22" fill="url(#day-${day})"/><circle cx="${star.x}" cy="${star.y}" r="3.6" fill="${ink}"/>` : `<circle cx="${star.x}" cy="${star.y}" r="3.2" fill="${LightColors.backgroundPure}" stroke="${ink}" stroke-width="0.9"/>`}
  </svg>`;
}

/** The whole series on one page: every star with the number of its day. */
function daysMap(series: ReturnType<typeof librarySeries>, ink: string): string {
  const wide = 300;
  const { at, out, joined, segments } = paperSky(series, wide, series.kept.length);
  const numbered = at.length <= 31;
  return `<svg class="map" viewBox="0 0 ${LEAF} 238" aria-hidden="true">
    <path d="${joined || 'M0 0'}" fill="none" stroke="${ink}" stroke-opacity="0.6" stroke-width="0.9" stroke-linecap="round"/>
    ${at.map(({ x, y }, day) => {
    const number = numbered ? beside({ x, y }, segments, at) : null;
    return `<circle cx="${x}" cy="${y}" r="${out[day] ? 2.6 : 1.3}" fill="${ink}" fill-opacity="${out[day] ? 1 : 0.35}"/>${number ? `<text x="${n(number.x)}" y="${n(number.y + 2.8)}" text-anchor="middle" font-size="8" fill="${ink}" fill-opacity="${out[day] ? 1 : 0.5}">${day + 1}</text>` : ''}`;
  }).join('')}
  </svg>`;
}

/** A small star over the line of the day. */
const STAR = 'M8 0C8.5 5.4 10.6 7.5 16 8C10.6 8.5 8.5 10.6 8 16C7.5 10.6 5.4 8.5 0 8C5.4 7.5 7.5 5.4 8 0Z';

const passage = (text: string, source: string, name: string) => `<p class="${name} split keep">${words(text)}</p><p class="source ${name.split(' ').map((one) => `${one}-source`).join(' ')}">${escape(source)}</p>`;
const label = (text: string) => `<h3 class="label keep">${escape(text)}</h3>`;
const ruled = (count: number) => `<div class="ruled">${'<div></div>'.repeat(count)}</div>`;

const dayTitle = ({ title, dayNumber }: Devotional['days'][number]) => (title?.trim() ? smartQuotes(title) : `Day ${dayNumber}`);

/** The days a book holds: up to the last one read, and any the reader wrote on. What is still to come stays a surprise. */
export function bookDays(days: Devotional['days'], entries: readonly Pick<BookEntry, 'dayNumber'>[] = []): Devotional['days'] {
  const last = Math.max(0, ...days.filter(({ isRead }) => isRead).map(({ dayNumber }) => dayNumber));
  return days.filter(({ dayNumber }) => dayNumber <= last || entries.some((entry) => entry.dayNumber === dayNumber));
}

function dayPages(day: Devotional['days'][number], entries: readonly BookEntry[], moods: readonly string[], picture: string, ink: string): string {
  const study = normalizeWordStudy(day.wordStudy);
  const answers = entries.flatMap(({ questionResponses }) => questionResponses ?? []).filter(({ response }) => response?.trim());
  const asked = day.reflectionQuestions ?? [];
  const answerTo = (question: string) => answers.filter((answer) => answer.question === question);
  const wrote = entries.flatMap(({ content, soapResponses: soap, prayerRequests }) => [
    noteText(content ?? ''),
    ...(soap ? [soap.scripture, soap.observation, soap.application, soap.prayer] : []),
    ...(prayerRequests ?? []).flatMap((prayer) => [prayer.text, howAnswered(prayer)]),
  ]).filter((text) => text && !isBlank(text));
  const question = (text: string, replies: readonly { response: string }[]) => `
    <p class="question keep">${words(smartQuotes(text))}</p>
    ${replies.length ? replies.map(({ response }) => paragraphs(noteText(response), 'mine')).join('') : ruled(3)}`;
  const others = answers.filter((answer) => !asked.includes(answer.question));

  return `<section class="run" data-day="${day.dayNumber}">
    <header class="opening keep">
      ${picture}
      <p class="when">${escape([`Day ${day.dayNumber}`, longDate(day.readAt), moods.length ? `You felt ${moods.map((mood) => mood.toLowerCase()).join(', then ')}` : null].filter(Boolean).join(' · '))}</p>
      <h2>${escape(dayTitle(day))}</h2>
    </header>
    ${day.scriptureText ? passage(quoted(day.scriptureText), day.scriptureReference, day.scriptureText.length > LONG_PASSAGE ? 'verse long' : 'verse') : ''}
    ${paragraphs(day.bodyText || '', 'body', (day.bodyText ?? '').trim().split('\n')[0].length > 170 ? 'body first' : 'body')}
    ${day.quotableLine ? `<div class="line"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${STAR}" fill="${ink}"/></svg><p>${words(smartQuotes(day.quotableLine))}</p></div>` : ''}
    ${(day.quotes ?? []).map((quote) => passage(quoted(quote.text ?? ''), quote.author, 'aside')).join('')}
    ${day.crossReferences?.length ? label('Read next to this') + day.crossReferences.map((other) => passage(other.text ?? '', other.reference, 'aside')).join('') : ''}
    ${day.contextNote ? label('Where it comes from') + paragraphs(day.contextNote, 'small') : ''}
    ${typeof study === 'string' ? label('A word') + paragraphs(study, 'small') : isStructuredWordStudy(study) ? `${label('A word')}<p class="small keep"><strong>${escape(study.term)}</strong> (${escape(study.original)})</p>${paragraphs(study.meaning, 'small')}` : ''}
    ${day.closingPrayer ? label('A prayer') + paragraphs(day.closingPrayer, 'prayer') : ''}
    ${asked.length || others.length ? label('Go deeper') + asked.map((text) => question(text, answerTo(text))).join('') + others.map((answer) => question(answer.question, [answer])).join('') : ''}
    ${wrote.length ? label('What you wrote') + wrote.map((text) => paragraphs(text, 'mine')).join('') : ''}
  </section>`;
}

const closing = { width: BOOK_PAGE.width, tall: 400 };
const cover = { width: BOOK_PAGE.width, tall: 560 };

/**
 * Lays the book out page by page, once the letters have loaded. Paragraphs run
 * on over a page's foot, as often as they need to, and headings go with what
 * they head. Nothing is ever cut off at a foot. Without scripts (Android prints
 * without them) the same book still prints, as one long run.
 */
const PAGINATE = `
document.body.offsetHeight;
window.addEventListener('load', function () {
  var book = document.getElementById('book');
  var runs = Array.prototype.slice.call(book.children);
  document.documentElement.className = 'paged';
  // These pages bring their own margins.
  document.head.appendChild(document.createElement('style')).textContent = '@page { margin: 0; }';
  var number = 0, leaf, page;
  function open(run, name) {
    number += 1;
    page = document.createElement('div');
    page.className = 'page ' + (name || run.className.replace('run', ''));
    leaf = document.createElement('div');
    leaf.className = 'leaf';
    page.appendChild(leaf);
    if (!name) {
      var foot = document.createElement('div');
      foot.className = 'foot';
      foot.innerHTML = '<span></span><span></span>';
      foot.firstChild.textContent = book.getAttribute('data-title');
      foot.lastChild.textContent = number;
      page.appendChild(foot);
    }
    book.appendChild(page);
  }
  function full() { return leaf.scrollHeight > leaf.clientHeight + 1; }
  // Alone on its page a paragraph has to be split wherever it can be.
  function split(block, alone, letters) {
    // Chinese and Japanese, or one long link, have no spaces to part at.
    letters = letters || block.textContent.length > block.textContent.split(' ').length * 40;
    var by = letters ? '' : ' ';
    var all = letters ? Array.from(block.textContent) : block.textContent.split(' '), low = 0, high = all.length;
    var kept = block.innerHTML;
    while (low < high) {
      var middle = Math.ceil((low + high) / 2);
      block.textContent = all.slice(0, middle).join(by);
      if (full()) high = middle - 1; else low = middle;
    }
    block.textContent = all.slice(0, low).join(by);
    var line = parseFloat(getComputedStyle(block).lineHeight);
    var first = low ? block.getBoundingClientRect().height : 0;
    var rest = block.cloneNode(false);
    rest.textContent = all.slice(low).join(by);
    leaf.appendChild(rest);
    var last = rest.getBoundingClientRect().height;
    leaf.removeChild(rest);
    if (alone ? !low : first < line * 1.6 || last < line * 1.6) {
      block.innerHTML = kept;
      return alone && !letters ? split(block, true, true) : null;
    }
    block.classList.add('goes-on');
    rest.classList.add('went-on');
    return rest;
  }
  runs.forEach(function (run) {
    var name = run.getAttribute('data-page');
    open(run, name);
    if (run.hasAttribute('data-day')) {
      var entry = book.querySelector('[data-for="' + run.getAttribute('data-day') + '"]');
      if (entry) entry.textContent = number;
    }
    var blocks = Array.prototype.slice.call(run.children);
    while (blocks.length) {
      var block = blocks.shift();
      leaf.appendChild(block);
      if (name || !full()) continue;
      var alone = leaf.children.length === 1;
      var rest = block.classList.contains('split') ? split(block, alone) : null;
      if (rest) { open(run, name); blocks.unshift(rest); continue; }
      // What can't be split is made to fit.
      if (alone) { block.style.zoom = leaf.clientHeight / leaf.scrollHeight; continue; }
      var over = [block];
      while (leaf.children.length > over.length + 1 && leaf.children[leaf.children.length - over.length - 1].classList.contains('keep')) over.unshift(leaf.children[leaf.children.length - over.length - 1]);
      // A day's name never stays behind by itself: some of the passage under it is kept there.
      if (leaf.children.length === over.length + 1 && leaf.firstChild.classList.contains('keep') && over[0].classList.contains('split')) {
        over.slice(1).forEach(function (one) { leaf.removeChild(one); });
        leaf.style.height = leaf.clientHeight - parseFloat(getComputedStyle(over[0]).lineHeight) * 2.2 + 'px';
        rest = split(over[0], false);
        leaf.style.height = '';
        if (rest) { open(run, name); blocks = [rest].concat(over.slice(1), blocks); continue; }
      }
      open(run, name);
      blocks = over.concat(blocks);
    }
    // The lines to write on take what room the last page has left.
    var ruled = Array.prototype.slice.call(leaf.querySelectorAll('.ruled'));
    for (var more = 0; ruled.length && more < 5; more += 1) {
      ruled.forEach(function (lines) { lines.appendChild(document.createElement('div')); });
      if (!full()) continue;
      ruled.forEach(function (lines) { lines.removeChild(lines.lastChild); });
      break;
    }
    book.removeChild(run);
  });
});`;

/** The series as a book to print or keep: a night cover, a page for each day it had, and the picture they drew. */
export function seriesBookHTML(devotional: Devotional, options: SeriesBookOptions = {}, printedBible: BibleTranslation | null = null): string {
  const accent = accents(options.accentColor);
  const series = librarySeries(devotional, null);
  const { figure, kept, complete } = series;
  const title = smartQuotes(devotional.title);
  const reader = devotional.userContext?.name?.trim();
  const { finished } = finishedSeriesSummary(devotional, { highlights: [], bookmarks: [], journalEntries: [] });
  const notice = TRANSLATION_NOTICES.find((item) => item.id === printedBible);

  const front = plateBox(cover.width, cover.tall);
  const night = plateSvg(
    seriesPlate({ seed: devotional.id, figure, kept, box: front.box, dust: 190 }),
    { line: accent.night, light: accent.night, paper: false },
    'cover',
  );
  const back = plateBox(closing.width, closing.tall);
  const last = plateSvg(
    seriesPlate({ seed: `${devotional.id}-last`, figure, kept, box: back.box, dust: 150 }),
    { line: accent.night, light: accent.night, paper: false },
    'closing',
  );

  const held = bookDays(devotional.days, options.journalEntries);
  const days = held.map((day) => dayPages(
    day,
    options.journalEntries?.filter(({ dayNumber }) => dayNumber === day.dayNumber) ?? [],
    [...new Set(options.checkIns?.filter(({ dayNumber }) => dayNumber === day.dayNumber).map(({ moodLabel }) => moodLabel) ?? [])],
    dayPicture(series, day.dayNumber, accent.paper),
    accent.paper,
  )).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escape(title)} - Unfold</title>
<style>
${readingWrapCSS}
@font-face { font-family: 'PP Editorial New'; src: url(data:font/woff2;base64,${DISPLAY_SERIF_WOFF2_BASE64}) format('woff2'); }
@page { size: letter; margin: 0.8in 1in; }
@page whole { margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
:root { --u: 1pt; }
body { font-family: ${WebFontStack.reading}; font-size: ${u(11.5)}; line-height: 1.62; color: ${LightColors.text}; background: ${LightColors.backgroundPure}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
h1, h2, .verse, .line, .mine, .drew { font-family: ${WebFontStack.display}; font-weight: normal; }
svg { display: block; }

.run, .cover { break-after: page; }
.back { break-after: auto; }
.run:last-child { break-after: auto; }
.cover { page: whole; }
.keep { break-after: avoid; }
.line, .question, .ruled, .opening { break-inside: avoid; }

.paged .page { position: relative; width: 100%; aspect-ratio: ${BOOK_PAGE.width} / ${BOOK_PAGE.height - SHORT}; container-type: inline-size; overflow: hidden; break-after: page; break-inside: avoid; }
.paged .page:last-child { break-after: auto; }
.paged .leaf, .paged .foot { --u: calc(100cqw / ${BOOK_PAGE.width}); position: absolute; }
.paged .leaf { font-size: ${u(11.5)}; }
.paged .leaf { left: ${u(92)}; right: ${u(92)}; top: ${u(76)}; height: ${u(622)}; }
.paged .page.whole { box-shadow: 0 1pt 0 ${DarkColors.background}; }
.paged .page.whole .leaf { inset: 0; height: auto; }
.foot { left: ${u(92)}; right: ${u(92)}; bottom: ${u(44)}; display: flex; justify-content: space-between; font-family: ${WebFontStack.ui}; font-size: ${u(8)}; color: ${LightColors.textMuted}; }

.cover { position: relative; height: 100vh; background: ${DarkColors.background}; color: ${DarkColors.text}; text-align: center; overflow: hidden; }
.paged .cover { height: 100%; }
.front svg { position: absolute; left: 0; top: ${u(26)}; width: 100%; height: auto; }
.cover-words { position: absolute; left: ${u(64)}; right: ${u(64)}; top: ${u(594)}; }
.back svg { position: absolute; left: 0; top: ${u(70)}; width: 100%; height: auto; }
.back .cover-words { left: ${u(110)}; right: ${u(110)}; top: ${u(500)}; }
.cover h1 { font-size: ${u(title.length > 90 ? 22 : title.length > 44 ? 30 : 40)}; line-height: 1.12; letter-spacing: -0.01em; }
.cover p { font-family: ${WebFontStack.ui}; font-size: ${u(9.5)}; color: ${accent.night}; margin-top: ${u(12)}; }
.cover .by { position: absolute; left: 0; right: 0; bottom: ${u(40)}; color: ${DarkColors.textMuted}; }

.contents h2 { text-align: center; margin-bottom: ${u(18)}; }
.entry { display: flex; align-items: baseline; gap: ${u(14)}; padding: ${u(9)} 0; border-bottom: 1px solid ${LightColors.border}; break-inside: avoid; }
.entry .day { width: ${u(18)}; color: ${accent.paper}; }
.entry .day, .entry .source, .entry .at { font-family: ${WebFontStack.ui}; font-size: ${u(9)}; font-variant-numeric: tabular-nums; }
.entry .name { flex: 1; font-family: ${WebFontStack.display}; font-size: ${u(14)}; line-height: 1.3; }
.entry .source, .entry .at { color: ${LightColors.textMuted}; margin: 0; }
.entry .at { width: ${u(18)}; text-align: right; }

.opening { text-align: center; margin-bottom: ${u(20)}; }
.day-picture, .map { width: 100%; height: auto; }
.day-picture { margin-top: ${u(-18)}; margin-bottom: ${u(12)}; }
.map { margin: ${u(-6)} 0 ${u(18)}; }
.map text { font-family: ${WebFontStack.ui}; }
.when { font-family: ${WebFontStack.ui}; font-size: ${u(9)}; color: ${accent.paper}; margin-bottom: ${u(8)}; }
h2 { font-size: ${u(30)}; line-height: 1.16; letter-spacing: -0.01em; }
.verse { font-size: ${u(15.5)}; line-height: 1.5; text-align: center; margin: 0 ${u(24)}; }
.long { font-size: ${u(13)}; line-height: 1.56; text-align: left; margin: 0; }
.source { font-family: ${WebFontStack.ui}; font-size: ${u(9)}; line-height: 1.5; color: ${accent.paper}; margin-top: ${u(6)}; }
.verse-source { text-align: center; margin-bottom: ${u(28)}; }
.long-source { text-align: left; }
.body { margin-bottom: ${u(11)}; }
.first { display: flow-root; }
.first:not(.went-on)::first-letter { float: left; font-family: ${WebFontStack.display}; font-size: ${u(56)}; line-height: 0.78; padding: ${u(5)} ${u(7)} 0 0; color: ${accent.paper}; }
.goes-on { margin-bottom: 0; }
.line { font-size: ${u(21)}; line-height: 1.36; color: ${accent.paper}; text-align: center; margin: ${u(30)} ${u(30)}; }
.line svg { width: ${u(11)}; height: ${u(11)}; margin: 0 auto ${u(12)}; }
.label { font-family: ${WebFontStack.ui}; font-size: ${u(9)}; font-weight: 600; color: ${LightColors.textMuted}; margin: ${u(24)} 0 ${u(8)}; }
.label:first-child { margin-top: 0; }
.aside { font-size: ${u(11)}; }
.aside-source { margin: ${u(3)} 0 ${u(14)}; }
.small { font-size: ${u(11)}; margin-bottom: ${u(8)}; }
.prayer { margin-bottom: ${u(8)}; }
.question { margin: ${u(6)} 0 ${u(6)}; }
.ruled { margin-bottom: ${u(18)}; }
.ruled div { height: ${u(25)}; border-bottom: 1px solid ${LightColors.border}; }
.mine { font-size: ${u(14)}; line-height: 1.5; color: ${accent.paper}; margin-bottom: ${u(12)}; }

.drew { font-size: ${u(30)}; line-height: 1.2; }
.back .words { font-family: ${WebFontStack.display}; font-size: ${u((options.pictureWords?.length ?? 0) > 240 ? 12 : 15)}; line-height: 1.5; color: ${DarkColors.text}; margin-top: ${u(16)}; }
.back .ended { color: ${DarkColors.textMuted}; }
.back .notice { position: absolute; left: ${u(64)}; right: ${u(64)}; bottom: ${u(40)}; font-size: ${u(7.5)}; line-height: 1.5; color: ${DarkColors.textMuted}; margin: 0; }
</style>
</head>
<body>
<main id="book" data-title="${escape(title)}">
  <section data-page="whole"><div class="cover front">
    <svg viewBox="0 0 ${cover.width} ${front.height}">${night}</svg>
    <div class="cover-words"><h1>${escape(title)}</h1><p>${escape(pdfCoverSubtitle(devotional.totalDays))}</p></div>
    <p class="by">${escape([reader, 'Unfold'].filter(Boolean).join(' · '))}</p>
  </div></section>
  ${held.length > 1 ? `<section class="run contents">
    <h2 class="keep">The days</h2>
    ${daysMap(series, accent.paper)}
    ${held.map((day) => `<div class="entry"><span class="day">${day.dayNumber}</span><span class="name">${escape(dayTitle(day))}</span><span class="source">${escape(day.scriptureReference)}</span><span class="at" data-for="${day.dayNumber}"></span></div>`).join('')}
  </section>` : ''}
  ${days}
  <section data-page="whole"><div class="cover back">
    <svg viewBox="0 0 ${closing.width} ${back.height}">${last}</svg>
    <div class="cover-words">
      <h2 class="drew">${escape(complete ? `${devotional.totalDays === 1 ? 'Your day' : 'Your days'} drew ${figure.name}.` : `${series.read} of ${kept.length} days read.`)}</h2>
      ${complete ? `${options.pictureWords ? `<p class="words">${words(quoted(options.pictureWords))}</p>` : ''}<p>${escape(figure.reference)}</p><p class="ended">${escape(finished)}</p>` : ''}
    </div>
    ${notice ? `<p class="notice">${escape(`${notice.name} (${notice.id}). ${notice.notice}`)}</p>` : ''}
  </div></section>
</main>
<script>${PAGINATE}</script>
</body>
</html>`;
}
