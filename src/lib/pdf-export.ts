import { readingWrapCSS, wrapEnding } from './good-rag';
import * as Print from 'expo-print';
import { isStructuredWordStudy, normalizeWordStudy } from './word-study';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { logger } from '@/lib/logger';
import type { BibleTranslation } from '@/lib/bible-db';
import { TRANSLATION_NOTICES, labelReference } from '@/lib/bible-translations';
import { MAX_RELATED_VERSES, scriptureWords } from '@/lib/scripture-words';
import { unwrapQuotes } from '@/lib/selection-share';
import type { Devotional } from './store';
import { pdfCoverSubtitle } from './series-length-copy';
import { ACCENT_THEMES, LightColors } from '@/constants/colors';
import { WebFontStack } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { DISPLAY_SERIF_WOFF2_BASE64 } from './display-font-base64';

// Paper is white, so the book prints in the light theme's ink.
const DEFAULT_ACCENT = LightColors.accent;
const BODY_COLOR = LightColors.text;
const MUTED_COLOR = LightColors.textMuted;
const HEADING_COLOR = LightColors.text;
const RULE_COLOR = LightColors.border;

/** Escape HTML special characters to prevent injection in the generated PDF */
function escapeHTML(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Validate that a string is a valid hex color; fall back to default. In dark
 * mode the reader's accent is the bright one, too pale to read on paper, so
 * the book prints with its light-mode partner.
 */
function safeAccentColor(color: string | undefined): string {
  if (!color) return DEFAULT_ACCENT;
  const bright = ACCENT_THEMES.find((theme) => theme.dark === color);
  if (bright) return bright.light;
  return /^#[0-9A-Fa-f]{6}$/.test(color) ? color : DEFAULT_ACCENT;
}

/** Options for customizing the PDF workbook export */
export interface PDFExportOptions {
  accentColor?: string;
  /** The reader's Bible translation, for the words of each passage. */
  translation?: BibleTranslation;
  journalEntries?: {
    dayNumber: number;
    content: string;
    questionResponses?: { question: string; response: string }[];
  }[];
  checkIns?: {
    dayNumber: number;
    mood: number;
    moodLabel: string;
  }[];
}

/** Sanitize a devotional title into a safe filename */
function sanitizeFilename(title: string): string {
  return title
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

/** Convert accent hex to rgba for print-safe callout tints and borders. */
function accentRgba(accent: string, opacity: number): string {
  const r = parseInt(accent.slice(1, 3), 16);
  const g = parseInt(accent.slice(3, 5), 16);
  const b = parseInt(accent.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

/** Get the accent-light color (8% opacity version for backgrounds) */
function accentLight(accent: string): string {
  return accentRgba(accent, 0.08);
}

/** Map mood number to emoji */
function moodEmoji(mood: number): string {
  switch (mood) {
    case 1: return '\u{1F61E}'; // disappointed
    case 2: return '\u{1F614}'; // pensive
    case 3: return '\u{1F642}'; // slightly smiling
    case 4: return '\u{1F60A}'; // smiling
    case 5: return '\u{1F64F}'; // folded hands / grateful
    default: return '\u{1F642}';
  }
}

/** Generate lined writing space HTML (empty lines with bottom borders) */
function generateLinedSpace(lineCount: number, accent: string): string {
  const lines: string[] = [];
  for (let i = 0; i < lineCount; i++) {
    lines.push(`<div class="writing-line"></div>`);
  }
  return lines.join('');
}

/**
 * The series with each passage in the Bible's own words, as the reader shows
 * it, and the translation after its reference. A passage the local Bible does
 * not have keeps the reading's own text and a plain reference, without quote
 * marks: the page adds them. `bible` is the Bible printed from, if any.
 */
async function withBibleWords(devotional: Devotional, translation: BibleTranslation = 'BSB'): Promise<{ devotional: Devotional; bible: BibleTranslation | null }> {
  let bible: BibleTranslation | null = null;
  const passage = async (reference: string, fallback: string, maxVerses: number) => {
    const found = reference ? await scriptureWords(reference, translation, { localOnly: true, maxVerses }) : null;
    if (found) bible = translation;
    return { reference: labelReference(reference, found?.translation), text: found?.text ?? unwrapQuotes(fallback) };
  };
  const days = await Promise.all(devotional.days.map(async (day) => {
    const scripture = await passage(day.scriptureReference, day.scriptureText, Infinity);
    return {
      ...day,
      scriptureReference: scripture.reference,
      scriptureText: scripture.text,
      crossReferences: day.crossReferences && await Promise.all(day.crossReferences.map(async (ref) => ({
        ...ref,
        ...await passage(ref.reference, ref.text, MAX_RELATED_VERSES),
      }))),
    };
  }));
  return { devotional: { ...devotional, days }, bible };
}

// Generate HTML content for the PDF
/** `printedBible` is the Bible its passages were printed from, whose notice goes on the last page. */
export function generateDevotionalHTML(devotional: Devotional, options?: PDFExportOptions, printedBible: BibleTranslation | null = null): string {
  const accent = safeAccentColor(options?.accentColor);
  const accentBg = accentLight(accent);
  const accentBorder = accentRgba(accent, 0.22);
  const journalMap = new Map<number, PDFExportOptions['journalEntries']>();
  const checkInMap = new Map<number, PDFExportOptions['checkIns']>();

  // Index journal entries by day number
  if (options?.journalEntries) {
    for (const entry of options.journalEntries) {
      if (!journalMap.has(entry.dayNumber)) {
        journalMap.set(entry.dayNumber, []);
      }
      journalMap.get(entry.dayNumber)!.push(entry);
    }
  }

  // Index check-ins by day number
  if (options?.checkIns) {
    for (const checkIn of options.checkIns) {
      if (!checkInMap.has(checkIn.dayNumber)) {
        checkInMap.set(checkIn.dayNumber, []);
      }
      checkInMap.get(checkIn.dayNumber)!.push(checkIn);
    }
  }

  const days = devotional.days.map((day, index) => {
    const pageNumber = index + 2; // cover is page 1
    const dayJournals = journalMap.get(day.dayNumber) ?? [];
    const dayCheckIns = checkInMap.get(day.dayNumber) ?? [];

    const crossRefsHTML = day.crossReferences?.length
      ? `
        <div class="section related-scripture">
          <h4>Related Scripture</h4>
          ${day.crossReferences
            .map(
              (ref) => `
            <div class="cross-ref">
              <span class="ref-label">${escapeHTML(ref.reference)}</span>
              <p class="ref-text">${wrapEnding(escapeHTML(ref.text))}</p>
            </div>
          `
            )
            .join('')}
        </div>
      `
      : '';

    const quotesHTML = day.quotes?.length
      ? `
        <div class="section quotes">
          ${day.quotes
            .map(
              (quote) => `
            <blockquote>
              <p>${wrapEnding('“' + escapeHTML(quote.text) + '”')}</p>
              <cite>&mdash; ${escapeHTML(quote.author)}</cite>
            </blockquote>
          `
            )
            .join('')}
        </div>
      `
      : '';

    const contextHTML = day.contextNote
      ? `
        <div class="section context">
          <h4>Historical Context</h4>
          <p>${wrapEnding(escapeHTML(day.contextNote))}</p>
        </div>
      `
      : '';

    const wordStudy = normalizeWordStudy(day.wordStudy);
    const wordStudyHTML = typeof wordStudy === 'string'
      ? `
        <div class="section word-study">
          <h4>Word Study</h4>
          <p>${wrapEnding(escapeHTML(wordStudy))}</p>
        </div>
      `
      : isStructuredWordStudy(wordStudy)
      ? `
        <div class="section word-study">
          <h4>Word Study</h4>
          <p class="word-study-term"><strong>${escapeHTML(wordStudy.term)}</strong> <em class="export-emphasis">(${escapeHTML(wordStudy.original)})</em></p>
          <p>${wrapEnding(escapeHTML(wordStudy.meaning))}</p>
        </div>
      `
      : '';

    // Go Deeper: Reflection questions with lined writing space + journal entries
    const reflectionHTML = day.reflectionQuestions?.length
      ? `
        <div class="section reflection go-deeper">
          <h4>Go deeper</h4>
          <ol>
            ${day.reflectionQuestions
              .map((q, qIndex) => {
                // Find any journal response for this question
                const journalResponse = dayJournals
                  .flatMap((j) => j.questionResponses ?? [])
                  .find((qr) => qr.question === q);

                const responseHTML = journalResponse
                  ? `<div class="journal-response"><em class="export-emphasis">${escapeHTML(journalResponse.response)}</em></div>`
                  : '';

                return `
                  <div class="question-block">
                    <li>${wrapEnding(escapeHTML(q))}</li>
                    ${responseHTML}
                    <div class="writing-space">
                      ${generateLinedSpace(6, accent)}
                    </div>
                  </div>
                `;
              })
              .join('')}
          </ol>
        </div>
      `
      : '';

    // My Reflections: Show journal content if it exists and wasn't covered by question responses
    const generalJournalContent = dayJournals
      .filter((j) => j.content && j.content.trim().length > 0)
      .map((j) => j.content);

    const myReflectionsHTML = generalJournalContent.length > 0
      ? `
        <div class="section my-reflections">
          <h4>My Reflections</h4>
          ${generalJournalContent.map((content) => `<p class="journal-text"><em class="export-emphasis">${escapeHTML(content)}</em></p>`).join('')}
        </div>
      `
      : '';

    const prayerHTML = day.closingPrayer
      ? `
        <div class="section prayer">
          <h4>A prayer</h4>
          <p class="prayer-text">${wrapEnding(escapeHTML(day.closingPrayer))}</p>
        </div>
      `
      : '';

    const quotableHTML = day.quotableLine
      ? `
        <div class="quotable">
          <p>${wrapEnding('“' + escapeHTML(day.quotableLine) + '”')}</p>
        </div>
      `
      : '';

    // Check-in mood for the day
    const checkInHTML = dayCheckIns.length > 0
      ? `
        <div class="section check-in-summary">
          <h4>Check-In</h4>
          <div class="mood-display">
            ${dayCheckIns.map((ci) => `<span class="mood-chip">${moodEmoji(ci.mood)} ${escapeHTML(ci.moodLabel)}</span>`).join(' ')}
          </div>
        </div>
      `
      : '';

    // My Prayer section with lined writing space
    const myPrayerHTML = `
      <div class="section my-prayer">
        <h4>My Prayer</h4>
        <div class="writing-space">
          ${generateLinedSpace(8, accent)}
        </div>
      </div>
    `;

    return `
      <div class="day page-break">
        <div class="day-header">
          <span class="day-number">Day ${day.dayNumber}</span>
          <h2 class="day-title">${escapeHTML(day.title)}</h2>
          <div class="title-rule"></div>
        </div>

        <div class="scripture">
          <span class="scripture-ref">${escapeHTML(day.scriptureReference)}</span>
          <p class="scripture-text">${wrapEnding('“' + escapeHTML(day.scriptureText) + '”')}</p>
        </div>

        <div class="body-text">
          ${escapeHTML(day.bodyText || '')
            .split('\n\n')
            .filter((p) => p.trim())
            .map((p) => `<p>${wrapEnding(p)}</p>`)
            .join('')}
        </div>

        ${quotableHTML}
        ${crossRefsHTML}
        ${quotesHTML}
        ${contextHTML}
        ${wordStudyHTML}
        ${reflectionHTML}
        ${myReflectionsHTML}
        ${checkInHTML}
        ${prayerHTML}
        ${myPrayerHTML}

        <div class="page-footer">
          <span class="footer-brand">Unfold</span>
          <span class="footer-page">${pageNumber}</span>
        </div>
      </div>
    `;
  });

  // My Journey summary page
  const completedDays = devotional.days.filter((d) => d.isRead).length;
  const totalCheckIns = options?.checkIns ?? [];
  const moodCounts = new Map<string, { count: number; emoji: string }>();

  for (const ci of totalCheckIns) {
    const key = ci.moodLabel;
    if (!moodCounts.has(key)) {
      moodCounts.set(key, { count: 0, emoji: moodEmoji(ci.mood) });
    }
    moodCounts.get(key)!.count++;
  }

  const moodSummaryHTML = moodCounts.size > 0
    ? `
      <div class="journey-mood-summary">
        <h4>My Mood Over Time</h4>
        <div class="mood-grid">
          ${Array.from(moodCounts.entries())
            .sort((a, b) => b[1].count - a[1].count)
            .map(
              ([label, { count, emoji }]) => `
              <div class="mood-item">
                <span class="mood-emoji">${emoji}</span>
                <span class="mood-label">${escapeHTML(label)}</span>
                <span class="mood-count">${count} ${count === 1 ? 'day' : 'days'}</span>
              </div>
            `
            )
            .join('')}
        </div>
      </div>
    `
    : '';

  const notice = TRANSLATION_NOTICES.find((item) => item.id === printedBible);

  const journeySummaryPage = `
    <div class="journey-page page-break">
      <div class="day-header">
        <span class="day-number">Summary</span>
        <h2 class="day-title">My Series</h2>
        <div class="title-rule"></div>
      </div>

      <div class="journey-stats">
        <div class="stat-card">
          <span class="stat-value">${completedDays}</span>
          <span class="stat-label">of ${devotional.totalDays} days completed</span>
        </div>
      </div>

      ${moodSummaryHTML}

      <div class="section final-reflection">
        <h4>Final Reflection</h4>
        <p class="reflection-prompt">As you look back on this series, what has God revealed to you? What will you carry forward?</p>
        <div class="writing-space writing-space-large">
          ${generateLinedSpace(12, accent)}
        </div>
      </div>

      ${notice ? `<p class="translation-notice">${escapeHTML(`${notice.name} (${notice.id}). ${notice.notice}`)}</p>` : ''}

      <div class="page-footer">
        <span class="footer-brand">Unfold</span>
        <span class="footer-page">${devotional.days.length + 2}</span>
      </div>
    </div>
  `;

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${escapeHTML(devotional.title)} - Unfold</title>
      <style>
        ${readingWrapCSS}
        @font-face {
          font-family: 'PP Editorial New';
          src: url(data:font/woff2;base64,${DISPLAY_SERIF_WOFF2_BASE64}) format('woff2');
          font-weight: 400;
          font-style: normal;
          font-display: swap;
        }

        @page {
          margin: 0.75in;
          size: letter;
        }

        * {
          box-sizing: border-box;
          margin: 0;
          padding: 0;
        }

        body {
          font-family: ${WebFontStack.reading};
          font-size: 11pt;
          line-height: 1.7;
          color: ${BODY_COLOR};
          background: ${LightColors.backgroundPure};
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
          orphans: 3;
          widows: 3;
        }

        /* ===========================
           RUNNING FOOTER (hidden — not supported in expo-print WebKit)
           =========================== */

        .running-footer {
          display: none;
        }

        /* ===========================
           COVER PAGE
           =========================== */

        .cover {
          background-color: ${LightColors.backgroundPure};
          margin: -0.75in;
          padding: 2in 1.2in 1.2in 1.2in;
          min-height: 100vh;
          page-break-after: always;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          position: relative;
        }

        .cover-content {
          text-align: center;
          flex: 1;
          display: flex;
          flex-direction: column;
          justify-content: center;
        }

        .cover-accent-line {
          width: 50px;
          height: 1.5px;
          background-color: ${accent};
          margin: 0 auto 0.4in auto;
        }

        .cover h1 {
          font-family: ${WebFontStack.display};
          font-size: 30pt;
          font-weight: normal;
          color: ${HEADING_COLOR};
          letter-spacing: 0.01em;
          line-height: 1.2;
          margin-bottom: 0.35in;
        }

        .cover .subtitle {
          font-family: ${WebFontStack.ui};
          font-size: 9pt;
          color: ${MUTED_COLOR};
          letter-spacing: 0.03em;
          margin-bottom: 0.25in;
        }

        .cover .accent-divider {
          width: 30px;
          height: 1px;
          background-color: ${accent};
          margin: 0 auto;
        }

        .cover-bottom {
          text-align: center;
          padding-top: 0.8in;
        }

        .cover .prepared-for {
          font-family: ${WebFontStack.ui};
          font-size: 8pt;
          color: ${MUTED_COLOR};
          letter-spacing: 0.02em;
          margin-bottom: 0.12in;
        }

        .cover .prepared-name {
          font-family: ${WebFontStack.display};
          font-size: 13pt;
          color: ${BODY_COLOR};
          font-weight: normal;
          margin-bottom: 0.8in;
        }

        .cover .brand-logo {
          display: block;
          margin: 0 auto;
          width: 40px;
          height: auto;
          opacity: 0.85;
        }

        /* ===========================
           PAGE BREAKS
           =========================== */

        .page-break {
          page-break-before: always;
        }

        /* ===========================
           DAY PAGES
           =========================== */

        .day {
          padding-top: 0.6in;
          position: relative;
        }

        .day-header {
          margin-bottom: 0.35in;
        }

        .day-number {
          font-family: ${WebFontStack.ui};
          font-size: 8pt;
          font-weight: 600;
          letter-spacing: 0.04em;
          color: ${MUTED_COLOR};
          display: block;
          margin-bottom: 0.08in;
        }

        .day-title {
          font-family: ${WebFontStack.display};
          font-size: 21pt;
          font-weight: normal;
          line-height: 1.25;
          color: ${HEADING_COLOR};
          margin-bottom: 0.12in;
        }

        .title-rule {
          width: 50px;
          height: 2px;
          background-color: ${accent};
          margin-top: 0.08in;
        }

        /* ===========================
           SCRIPTURE BLOCK
           =========================== */

        .scripture {
          margin: 0.3in 0;
          padding: 0.2in 0.3in;
          border: 1px solid ${accentBorder};
          border-radius: ${Radius.tag}px;
          background-color: ${accentBg};
          page-break-inside: avoid;
        }

        .scripture-ref {
          font-family: ${WebFontStack.ui};
          font-size: 8pt;
          font-weight: 600;
          letter-spacing: 0.03em;
          color: ${accent};
          display: block;
          margin-bottom: 0.06in;
        }

        .translation-notice {
          font-family: ${WebFontStack.ui};
          font-size: 8pt;
          line-height: 1.5;
          color: ${BODY_COLOR};
          margin-top: 0.3in;
          page-break-inside: avoid;
        }

    .export-emphasis { font-style: normal; font-weight: 600; }

        .scripture-text {
          font-family: ${WebFontStack.reading};
          font-style: normal;
          font-size: 11pt;
          color: ${BODY_COLOR};
          line-height: 1.8;
        }

        /* ===========================
           BODY TEXT
           =========================== */

        .body-text {
          margin: 0.3in 0;
        }

        .body-text p {
          font-size: 11pt;
          line-height: 1.7;
          margin-bottom: 0.15in;
          text-align: left;
          color: ${BODY_COLOR};
          orphans: 3;
          widows: 3;
        }

        /* ===========================
           QUOTABLE / PULL QUOTE
           =========================== */

        .quotable {
          margin: 0.35in 0.4in;
          padding: 0.25in 0;
          text-align: center;
          border-top: 1px solid ${RULE_COLOR};
          border-bottom: 1px solid ${RULE_COLOR};
          page-break-inside: avoid;
        }

        .quotable p {
          font-family: ${WebFontStack.display};
          font-size: 12pt;
          line-height: 1.5;
          color: ${accent};
        }

        /* ===========================
           SECTIONS (shared)
           =========================== */

        .section {
          margin: 0.25in 0;
          padding: 0.2in 0.25in;
          background-color: ${LightColors.fillSubtle};
          border-radius: ${Radius.xs}px;
          page-break-inside: avoid;
        }

        .section h4 {
          font-family: ${WebFontStack.ui};
          font-size: 8pt;
          font-weight: 600;
          letter-spacing: 0.03em;
          color: ${MUTED_COLOR};
          margin-bottom: 0.12in;
          padding-bottom: 0.06in;
          border-bottom: 1px solid ${RULE_COLOR};
        }

        .section p {
          font-size: 11pt;
          line-height: 1.65;
          color: ${BODY_COLOR};
        }

        /* ===========================
           RELATED SCRIPTURE
           =========================== */

        .related-scripture .cross-ref {
          margin-bottom: 0.15in;
          padding: 0.12in 0.15in;
          border: 1px solid ${accentBorder};
          border-radius: ${Radius.xs}px;
          background-color: ${accentBg};
        }

        .related-scripture .cross-ref:last-child {
          margin-bottom: 0;
        }

        .ref-label {
          font-family: ${WebFontStack.ui};
          font-size: 8pt;
          font-weight: 600;
          letter-spacing: 0.02em;
          color: ${accent};
          display: block;
          margin-bottom: 0.04in;
        }

        .ref-text {
          font-style: normal;
          font-size: 10pt;
          color: ${MUTED_COLOR};
          line-height: 1.6;
        }

        /* ===========================
           BLOCKQUOTES
           =========================== */

        blockquote {
          margin: 0.15in 0;
          padding: 0.12in 0.2in;
          border: 1px solid ${accentBorder};
          border-radius: ${Radius.xs}px;
          background-color: transparent;
          page-break-inside: avoid;
        }

        blockquote p {
          font-style: normal;
          font-size: 10pt;
          color: ${BODY_COLOR};
          line-height: 1.6;
        }

        blockquote cite {
          display: block;
          font-family: ${WebFontStack.ui};
          font-size: 9pt;
          color: ${MUTED_COLOR};
          margin-top: 0.06in;
          font-style: normal;
        }

        /* ===========================
           WORD STUDY
           =========================== */

        .word-study .word-study-term {
          font-size: 11pt;
          margin-bottom: 0.06in;
        }

        /* ===========================
           GO DEEPER / REFLECTION QUESTIONS
           =========================== */

        .go-deeper {
          page-break-inside: avoid;
        }

        .go-deeper ol {
          padding-left: 0.3in;
          list-style-type: decimal;
        }

        .go-deeper li {
          font-size: 10pt;
          line-height: 1.65;
          margin-bottom: 0.04in;
          color: ${BODY_COLOR};
          padding-left: 0.06in;
        }

        .journal-response {
          margin: 0.06in 0 0.1in 0;
          padding: 0.08in 0.15in;
          border: 1px solid ${accentBorder};
          background-color: ${accentBg};
          border-radius: ${Radius.bar}px;
        }

        .journal-response em {
          font-size: 10pt;
          line-height: 1.55;
          color: ${MUTED_COLOR};
        }

        /* ===========================
           WRITING LINES (for Go deeper + My Prayer)
           =========================== */

        .writing-space {
          margin: 0.1in 0 0.15in 0;
          page-break-inside: avoid;
        }

        .writing-line {
          height: 0.32in;
          border-bottom: 1px solid ${RULE_COLOR};
        }

        .writing-space-large .writing-line {
          height: 0.35in;
        }

        /* ===========================
           QUESTION BLOCK (question + writing lines as atomic unit)
           =========================== */

        .question-block {
          page-break-inside: avoid;
        }

        /* ===========================
           MY REFLECTIONS (journal entries)
           =========================== */

        .my-reflections .journal-text {
          font-size: 10pt;
          line-height: 1.6;
          color: ${MUTED_COLOR};
          margin-bottom: 0.12in;
          padding: 0.1in 0.15in;
          border: 1px solid ${accentBorder};
          background-color: ${accentBg};
          border-radius: ${Radius.bar}px;
        }

        /* ===========================
           CHECK-IN SUMMARY
           =========================== */

        .check-in-summary .mood-display {
          display: flex;
          flex-wrap: wrap;
          gap: 0.1in;
        }

        .mood-chip {
          font-family: ${WebFontStack.ui};
          font-size: 10pt;
          color: ${BODY_COLOR};
          background-color: ${LightColors.border};
          padding: 0.04in 0.12in;
          border-radius: 0.1in;
          display: inline-block;
        }

        /* ===========================
           MY PRAYER SECTION
           =========================== */

        .my-prayer {
          background-color: transparent;
          border: none;
          border-top: 1px solid ${RULE_COLOR};
          border-radius: 0;
          padding-top: 0.2in;
          page-break-inside: avoid;
        }

        /* ===========================
           REFLECTION QUESTIONS (legacy compat)
           =========================== */

        .reflection ol {
          padding-left: 0.3in;
          list-style-type: decimal;
        }

        .reflection li {
          font-size: 10pt;
          line-height: 1.65;
          margin-bottom: 0.1in;
          color: ${BODY_COLOR};
          padding-left: 0.06in;
        }

        /* ===========================
           PRAYER
           =========================== */

        .prayer {
          background-color: transparent;
          border: none;
          border-top: 1px solid ${RULE_COLOR};
          border-radius: 0;
          padding-top: 0.2in;
          page-break-inside: avoid;
        }

        .prayer-text {
          font-family: ${WebFontStack.reading};
          font-style: normal;
          font-size: 11pt;
          line-height: 1.75;
          color: ${MUTED_COLOR};
          text-align: left;
        }

        /* ===========================
           PAGE FOOTER (inline at bottom of each day)
           =========================== */

        .page-footer {
          margin-top: 0.5in;
          padding-top: 0.1in;
          border-top: 1px solid ${RULE_COLOR};
          display: flex;
          justify-content: space-between;
          font-family: ${WebFontStack.ui};
          font-size: 7pt;
          color: ${MUTED_COLOR};
        }

        .page-footer .footer-brand {
          letter-spacing: 0.03em;
        }

        .page-footer .footer-page {
          letter-spacing: 0.05em;
        }

        /* ===========================
           CONTEXT SECTION
           =========================== */

        .context p {
          font-size: 10pt;
          line-height: 1.65;
        }

        /* ===========================
           MY JOURNEY SUMMARY PAGE
           =========================== */

        .journey-page {
          padding-top: 0.6in;
          position: relative;
        }

        .journey-stats {
          margin: 0.35in 0;
          display: flex;
          justify-content: center;
        }

        .stat-card {
          text-align: center;
          padding: 0.3in 0.45in;
          border: 2px solid ${accent};
          border-radius: ${Radius.sm}px;
          background-color: ${accentBg};
        }

        .stat-value {
          font-family: ${WebFontStack.display};
          font-size: 32pt;
          font-weight: normal;
          color: ${accent};
          display: block;
          line-height: 1.1;
        }

        .stat-label {
          font-family: ${WebFontStack.ui};
          font-size: 9pt;
          color: ${MUTED_COLOR};
          letter-spacing: 0.05em;
          margin-top: 0.1in;
          display: block;
        }

        .journey-mood-summary {
          margin: 0.35in 0;
          padding: 0.2in 0.25in;
          background-color: ${LightColors.fillSubtle};
          border-radius: ${Radius.xs}px;
        }

        .journey-mood-summary h4 {
          font-family: ${WebFontStack.ui};
          font-size: 8pt;
          font-weight: 600;
          letter-spacing: 0.03em;
          color: ${MUTED_COLOR};
          margin-bottom: 0.12in;
          padding-bottom: 0.06in;
          border-bottom: 1px solid ${RULE_COLOR};
        }

        .mood-grid {
          display: flex;
          flex-wrap: wrap;
          gap: 0.12in;
        }

        .mood-item {
          display: flex;
          align-items: center;
          gap: 0.06in;
          padding: 0.05in 0.12in;
          background-color: ${LightColors.border};
          border-radius: 0.1in;
        }

        .mood-emoji {
          font-size: 14pt;
        }

        .mood-label {
          font-family: ${WebFontStack.ui};
          font-size: 9pt;
          color: ${BODY_COLOR};
        }

        .mood-count {
          font-family: ${WebFontStack.ui};
          font-size: 8pt;
          color: ${MUTED_COLOR};
          margin-left: 0.04in;
        }

        .final-reflection .reflection-prompt {
          font-family: ${WebFontStack.display};
          font-size: 10pt;
          color: ${MUTED_COLOR};
          margin-bottom: 0.2in;
          line-height: 1.6;
        }

        /* ===========================
           PRINT HELPERS
           =========================== */

        @media print {
          body {
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }

          .cover {
            background-color: ${LightColors.backgroundPure} !important;
          }

          .scripture {
            background-color: ${accentBg} !important;
            border-color: ${accentBorder} !important;
          }

          .quotable p {
            color: ${accent} !important;
          }

          .stat-card {
            border-color: ${accent} !important;
            background-color: ${accentBg} !important;
          }
        }
      </style>
    </head>
    <body>
      <!-- RUNNING FOOTER (repeats on every printed page via position:fixed) -->
      <div class="running-footer">
        <span class="footer-brand">Unfold</span>
      </div>

      <!-- COVER PAGE -->
      <div class="cover">
        <div class="cover-content">
          <div class="cover-accent-line"></div>
          <h1>${escapeHTML(devotional.title)}</h1>
          <p class="subtitle">${escapeHTML(pdfCoverSubtitle(devotional.totalDays))}</p>
          <div class="accent-divider"></div>
        </div>
        <div class="cover-bottom">
          <p class="prepared-for">Prepared for</p>
          <p class="prepared-name">${escapeHTML(devotional.userContext.name)}</p>
          <img class="brand-logo" src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAL4AAADGCAYAAABsBToxAAAACXBIWXMAAAsTAAALEwEAmpwYAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAvgSURBVHgB7d2JcdtGFAbgR0j0SLY1w1QQuAIrFYSqIEkFoSuwXEGkChxXYKoC0xWIrsByBYI7YEbHaCQeeY9e2BDMA8cusMf/zTDUYcWy9O/y7YFF59mzZwv6YZJ7iKTT6XxdLBYTfr6Q55ubmwsCsEiPTafTQ87nIef01/l8HvNzjz8Vp39EPZY6ueCXIeGXxvBJGgT/RQkaBDRJwv7w8DDgN//gxyFlgr1NneCvIq8SEv6P0hiur6/HBKCZBP7+/v41Z+yYSoQ9S3fw8yb80jPmb/Bjt9sdTyaThAAq0hH4lOng58mrwRk3ghEaAZTx/PnzPnei7+lHzV5L08HPkkbwDq8EsM3Tp0//4V7+hDRqM/jfcUse7ezsnF1dXY0IQFGD17f85oA0syL4GQk/TvEqACr05/RttkY724KfSvgx5gZwigYQJs6l1PMDMiQiO8X8GHCLv5QfADf+mCAYUtOTwdALW3v8VYZ4BfAf53HAT+/JMJeCLxIeCA9vb29PCbyzt7cX8ySH1PUxGWZrqbOO7L844cZ6qXoG8AiHXkqcmBrgWo+fh/LHE6q3v6SGuNbj58kA+PP+/v4xgdNUb98Y13v8rIR7/yP0/u5purcXrvf4WTF6fzdx6P+khvkUfNGLougt5v7dwhMWf1PDfCp18lD6OKCNMkf41uNnSelzidLHbtw5GdmLs43PwV+S0kctgYOFeEGyTy3YpQDIoheH//DJkyevuPSZEKykLvaI+c1eU5eO8t/3klrgc42/Cur+FVSdLftj+rlPGf95cWP7LCcjUMO8L3VypO4/x4zPD5n9Mf0Vnzb+8+LQ17p2tqrQgi8QfqXgprB4Op2anCBoJfihlTpZUusfhXoWEP/epbyQ0BcJnhwi9gsZ0Fb+QuzxU/ILP1cBCErJ0BO11CubFHLwxTL8IZU9Ut7w0wfyMMxlhB580Qul5m/yQg/bIfjfeD/gRegfQ/B/kPB/kGMtyDPyb0LoH0PwHzuU8JNn7u/vtR295wsE/2d9nvV4S55Qx+81vt/ddgj+asc+7Orkf8Nr3WdO+iLkBaxtnF7gUoPZz6Rp2pJ/Dh0yAAtY9pHAODnYzQxmg56r3wTB3yxWp/U6RX3PMcFaCP52A5fqfXXQ1oBgIwS/gCiK/nFhcUttR8DVZgUg+MXItgbjB5nWpS4miQm2QvCL69tc8qgSp09QCIJfgip5rJspQYlTHoJfTk8t/1ulyVOGfYHglyTL/3IaAVni4OBAtiMMCEpB8CtYLBbWzO3P53Nv9hU1CcGv5tCGga4a0MYEpSH4FVgy0MWAtiIEv7qe4WM3NlLHIsYElSD4NXCt/7qNXl+mL3mQPSCoDMGvp5Ven8ssOU8+JqgMwa+pjV4fvX19CH59jfb6mMnRA8HXgHv9Jm9lg5kcDRB8PeImVnPR2+uD4GvCff6TfTEjd8kzFYKvj59kxSpqB2afQAsEXyMe5A7IkKbv/O07BF8jmdokc/oE2iD4evVMDHLV/zMm0AbB10/7cX0NT5cGAcHXzFBI+wRaIfj6aS13UOaYgeCboa3cQZljBoJvAIf1D9KnT6Adgm9GrGMxS92dMCbQDsE35OHhQUe5E9ytSJuC4BvC5U6faup0OjpLJshA8A3h0P5ONeloPLAagm9Or06dr+p73NjBEATfoNls1qfqUN8bhOAbxKVK5fByqYTgG8TBr1zn89e+JDAGwTcrpurQ4xuE4JtVaYCLga15CL5hPMAt3XNzfY/QG4bgGzafz2Mqqc6gGIpB8A3j3jumkqp8DZSD4BtWpcdnvxIYheAbxr136RBzqYMa3zAE37w... [truncated]
        </div>
      </div>

      <!-- DAY PAGES -->
      ${days.join('')}

      <!-- MY JOURNEY SUMMARY PAGE -->
      ${journeySummaryPage}
    </body>
    </html>
  `;
}

// Export devotional to PDF and share
export async function exportDevotionalToPDF(
  devotional: Devotional,
  options?: PDFExportOptions
): Promise<boolean> {
  try {
    // Guard: devotional must have at least a title and days array
    if (!devotional?.title || !devotional?.days) {
      logger.warn('[PDF Export] Invalid devotional data — missing title or days');
      return false;
    }

    const printed = await withBibleWords(devotional, options?.translation);
    const html = generateDevotionalHTML(printed.devotional, options, printed.bible);

    // Generate PDF (expo-print creates a UUID-named file)
    // margins in points (72 PPI): 0.75in = 54pt
    const { uri } = await Print.printToFileAsync({
      html,
      base64: false,
      margins: { top: 54, right: 54, bottom: 54, left: 54 },
    });

    logger.log('[PDF Export] Generated PDF at:', uri);

    // Copy the file with a clean name to the cache directory
    const sanitizedTitle = sanitizeFilename(devotional.title);
    const desiredName = `${sanitizedTitle || 'Devotional'}.pdf`;
    let finalUri = uri;

    try {
      const sourceFile = new File(uri);
      const cacheDir = Paths.cache;
      const destFile = new File(cacheDir, desiredName);
      // Remove existing file with same name if present
      if (destFile.exists) {
        destFile.delete();
      }
      sourceFile.move(destFile);
      finalUri = destFile.uri;
      logger.log('[PDF Export] Moved PDF to:', finalUri);
    } catch (moveError: any) {
      logger.warn('[PDF Export] Move failed:', moveError?.message || moveError);
      // Fall back to the original UUID-named file
    }

    // Check if sharing is available
    const isAvailable = await Sharing.isAvailableAsync();

    if (isAvailable) {
      // Share the PDF with the clean filename
      await Sharing.shareAsync(finalUri, {
        mimeType: 'application/pdf',
        dialogTitle: `${devotional.title} - Unfold`,
        UTI: 'com.adobe.pdf',
      });
      return true;
    } else {
      logger.log('[PDF Export] Sharing not available on this platform');
      return false;
    }
  } catch (error) {
    logger.error('[PDF Export] Error:', error);
    return false;
  }
}

// Check if PDF export is supported on this platform
export function isPDFExportSupported(): boolean {
  // PDF export is supported on iOS and Android, not on web
  return Platform.OS !== 'web';
}
