/**
 * Colors that belong to a picture rather than to the interface: printed covers,
 * share cards, the companion's face. They do not follow the theme. Anything a
 * reader reads or presses uses `useTheme().colors`.
 */
import { LightColors, DarkColors } from './colors';

/** Cover cloths, in the order that gives each series its cover. Never reorder. */
export const BOOK_CLOTH = [
  '#414832',
  '#B8AA8D',
  '#393934',
  '#88553E',
  '#293D49',
  '#573C43',
  '#465461',
  '#8A682D',
  '#3D4935',
  '#B1A58D',
  '#3F403A',
  '#86563E',
  '#2E4654',
  '#543A43',
  '#414B34',
  '#C0B194',
  '#384832',
  '#3A3935',
  '#896C36',
  '#485A68',
] as const;
/** Titles pressed into the cloth. The darker foil is for the three pale cloths. */
export const BOOK_FOIL = { light: '#CCAE72', dark: '#705A32' } as const;
/** Words on a cover, where the ornament's foil is too close to the cloth to read. */
export const BOOK_INK = { pale: '#FFF6E2', dark: '#3F3018' } as const;
export const BOOK_PAPER = '#D3C4A6';
/** The page edges of a book that has been read to its end. */
export const BOOK_GILT = ['#A77F36', '#F0D798', '#C39A4C', '#EBCF8A'] as const;
export const BOOK_SHADOW = { page: '#4A2F17', board: '#120D08' } as const;

/** The open book. Text on it uses the theme. */
export const BOOK_PAGE = {
  dark: { muted: '#C9BFAD', surface: '#1C1B17', light: '#2C291F', fold: '#5A503C', rim: '#494237', rule: '#4C4231' },
  light: { muted: '#72634F', surface: '#F6EEDF', light: '#FFFAF0', fold: '#E4D4B9', rim: '#D9CBB4', rule: '#D2BEA0' },
} as const;

/** Backgrounds for a shared verse. The words sit on this color. */
export const VERSE_CARD = {
  midnight: DarkColors.background,
  cream: LightColors.background,
  parchment: '#F5EEE0',
  ocean: '#0A1628',
  forest: '#0D1A0D',
  dusk: '#1A0F1E',
  clay: '#2C1E14',
  slate: '#1C2833',
} as const;

/** The light that falls on each of those: its heart, its body, and the air around it. */
export const VERSE_LIGHT = {
  midnight: { heart: '#FFF3D6', body: '#C8A55C', air: '#5A421C' },
  cream: { heart: '#FFFFFF', body: '#FFE3AE', air: '#F6CDA4' },
  parchment: { heart: '#FFFDF6', body: '#FBD28A', air: '#E3AF72' },
  ocean: { heart: '#F2F8FF', body: '#7FA8DC', air: '#1F4F86' },
  forest: { heart: '#F6FFDF', body: '#A9C46C', air: '#2F5A30' },
  dusk: { heart: '#FFEDE6', body: '#D98AA4', air: '#5B3172' },
  clay: { heart: '#FFEFD8', body: '#E08D4B', air: '#7A3D1C' },
  slate: { heart: '#FFF4E4', body: '#E2B48C', air: '#496A86' },
} as const;

/** Backgrounds for a shared cover, as three gradient stops. */
export const COVER_CARD = {
  sage: ['#EEF3EA', '#CAD7C8', '#91A99A'],
  rose: ['#FBF0E8', '#E8C8BD', '#B98888'],
  dusk: ['#F1EBF5', '#D5C6E1', '#9D8DAF'],
  midnight: ['#617487', '#344457', '#142233'],
} as const;

/**
 * The light a companion can be made of, each an hour of the day: the edge of its
 * body, its middle, its heart, and the light it gives. Pearl, which is noon, is
 * where it starts. Then morning, dawn, the meadow, moonlight and evening.
 */
export const COMPANION_TONES = {
  pearl: { edge: '#C2914A', mid: '#F0CE8A', core: '#FFFAEE', glow: '#D9AE62' },
  honey: { edge: '#B99A4C', mid: '#EEDC9A', core: '#FFFDEE', glow: '#D9C478' },
  rose: { edge: '#C97A55', mid: '#F6BE9C', core: '#FFF6EC', glow: '#E8A07C' },
  sage: { edge: '#7E9150', mid: '#CFDBA0', core: '#FBFDEB', glow: '#AFC27C' },
  sky: { edge: '#5F7FB0', mid: '#B4CCEC', core: '#F6FAFF', glow: '#86A9DA' },
  dusk: { edge: '#8F6FA3', mid: '#D8BDDD', core: '#FCF4FA', glow: '#B695C6' },
} as const;

/** The wash behind verses a reader has selected. */
export const VERSE_SELECTION = {
  light: 'rgba(78, 68, 54, 0.30)',
  dark: 'rgba(255, 246, 224, 0.72)',
} as const;

/** The page behind each card of the yearly recap. Each has its own mood. */
export const CARD_BACKGROUNDS = [
  // 0 Hook: deep black → warm brown center → black : cinematic
  { colors: ['#060504', '#1A140E', '#0A0806', '#060504'], locations: [0, 0.35, 0.7, 1] },
  // 1 Days: warm amber bloom
  { colors: ['#0D0A06', '#1C1508', '#120E06', '#0A0806'], locations: [0, 0.4, 0.75, 1] },
  // 2 Archetype: rich gold atmosphere : the crown jewel
  { colors: ['#0E0B05', '#241A08', '#1A1306', '#0A0806'], locations: [0, 0.35, 0.7, 1] },
  // 3 Scripture: cool teal : shift the whole mood
  { colors: ['#060A0D', '#0A161E', '#08101A', '#06080A'], locations: [0, 0.4, 0.75, 1] },
  // 4 Heart: warm rose : emotional
  { colors: ['#0D0608', '#1E0A10', '#180812', '#0A0608'], locations: [0, 0.4, 0.75, 1] },
  // 5 Journal: deep forest : contemplative
  { colors: ['#060D08', '#0A1E10', '#081A0E', '#060A08'], locations: [0, 0.4, 0.75, 1] },
  // 6 Streak: fire orange : intensity
  { colors: ['#0D0806', '#1E1208', '#1A0E06', '#0A0806'], locations: [0, 0.35, 0.7, 1] },
  // 7 Closing: return to gold : full circle
  { colors: ['#0E0B05', '#201808', '#1A1306', '#0A0806'], locations: [0, 0.35, 0.7, 1] },
] as const;

/** The pages with a color of their own. Every other page takes the reader's accent. */
export const CARD_ACCENTS = {
  scripture: '#6BB3C9', // teal
  heart: '#C97B8B', // rose
  journal: '#7BC98B', // sage green
} as const;

