/**
 * Colors that belong to a picture rather than to the interface: printed covers,
 * share cards, the companion's face. They do not follow the theme. Anything a
 * reader reads or presses uses `useTheme().colors`.
 */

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
export const BOOK_PAPER = '#D3C4A6';
export const BOOK_SHADOW = { page: '#4A2F17', board: '#120D08' } as const;

/** The open book. Text on it uses the theme. */
export const BOOK_PAGE = {
  dark: { muted: '#C9BFAD', surface: '#1C1B17', light: '#2C291F', fold: '#5A503C', rim: '#494237', rule: '#4C4231' },
  light: { muted: '#72634F', surface: '#F6EEDF', light: '#FFFAF0', fold: '#E4D4B9', rim: '#D9CBB4', rule: '#D2BEA0' },
} as const;

/** Backgrounds for a shared verse. */
export const VERSE_CARD = {
  midnight: '#0A0A0A',
  cream: '#FAF7F2',
  parchment: '#F5EEE0',
  ocean: '#0A1628',
  forest: '#0D1A0D',
  dusk: '#1A0F1E',
  clay: '#2C1E14',
  slate: '#1C2833',
} as const;

/** Backgrounds for a shared cover, as three gradient stops. */
export const COVER_CARD = {
  parchment: ['#FBF7EF', '#F1E4D0', '#D7C1A0'],
  sage: ['#EEF3EA', '#CAD7C8', '#91A99A'],
  rose: ['#FBF0E8', '#E8C8BD', '#B98888'],
  mist: ['#EEF3F8', '#CFDCE7', '#91ABC3'],
  dusk: ['#F1EBF5', '#D5C6E1', '#9D8DAF'],
  midnight: ['#617487', '#344457', '#142233'],
} as const;

/** The companion's pearl. */
export const PEARL = {
  lit: '#FFF9F0',
  mid: '#E6D7C2',
  dark: '#9C866D',
  eye: '#493D32',
  eyeDeep: '#211B17',
  halo: '#D0AA5F',
} as const;

/** The wash behind verses a reader has selected. */
export const VERSE_SELECTION = {
  light: 'rgba(78, 68, 54, 0.30)',
  dark: 'rgba(255, 246, 224, 0.72)',
} as const;
