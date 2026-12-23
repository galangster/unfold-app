import { FONT_SIZE_VALUES, type FontSize } from './reading-size';

export type ReflectionFontSize = FontSize;

export type ReflectionTypography = {
  questionFontSize: number;
  questionLineHeight: number;
  responseFontSize: number;
  responseLineHeight: number;
  previewFontSize: number;
  previewLineHeight: number;
};

export function reflectionBodyPx(fontSize: ReflectionFontSize): number {
  return FONT_SIZE_VALUES[fontSize].body;
}

/**
 * Reflection prompts should follow the reader's text size preference,
 * but stay a touch quieter than the main devotional body so stacked questions
 * do not dominate the screen.
 */
export function getReflectionTypography(fontSize: ReflectionFontSize): ReflectionTypography {
  const body = reflectionBodyPx(fontSize);
  const preview = Math.max(12, body - 2);

  return {
    questionFontSize: body,
    questionLineHeight: Math.round(body * 1.65),
    responseFontSize: body,
    responseLineHeight: Math.round(body * 1.55),
    previewFontSize: preview,
    previewLineHeight: Math.round(preview * 1.5),
  };
}
