import { LightColors } from '@/constants/colors';

/**
 * The library's own room: a darker, warmer shelf than the rest of the app, so
 * covers read as objects on wood. Shared by the shelf, the open book and the
 * opening transition. Text pairs pass 4.5:1 on `ground`.
 */
export interface LibraryPalette {
  ground: string;
  text: string;
  quiet: string;
  paper: string;
  ink: string;
  shelfGlow: readonly [string, string, string];
  shelfEdge: string;
}

export const LIBRARY_PALETTE: { dark: LibraryPalette; light: LibraryPalette } = {
  dark: {
    ground: '#11120F',
    text: '#D5C6AC',
    quiet: '#AEA596',
    paper: '#1B1C17',
    ink: '#E6DCC9',
    shelfGlow: ['#B18C482A', '#66512C44', '#17181100'],
    shelfEdge: '#B2985D70',
  },
  light: {
    ground: '#F5F0E7',
    text: LightColors.text,
    quiet: LightColors.textMuted,
    paper: '#F5EEDF',
    ink: '#302C22',
    shelfGlow: ['#B18C483A', '#AE936431', '#F5F0E700'],
    shelfEdge: '#B29C6C80',
  },
};
