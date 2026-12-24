import { useColorScheme } from 'react-native';

export const LIGHT = {
  dark: false, paper: '#FAF7F2', paper0: 'rgba(250,247,242,0)', ink: '#1C1710', soft: '#5A5145', /** The words that ask for an answer. They stand on the sky, whatever its hour. */ prompt: '#4C4439', line: 'rgba(28,23,16,.14)',
  fill: '#DCB158', accent: '#6B5524', kept: 'rgba(244,196,96,.36)', ring: 'rgba(28,23,16,.26)',
  glow: '255,190,80', onFill: '#1C1710',
  gold: ['#F4C770', '#E4AA4A'] as [string, string], /** A fine edge of its own, so it keeps its shape on an evening's yellow. */ goldEdge: 'inset 0 1.5px 0.5px rgba(255,248,226,.55), inset 0 0 0 1px rgba(150,88,18,.2)', goldFall: '0 8px 24px -4px rgba(196,120,30,.4)',
  lamp: ['#FFE7A0', '#EE9A28'] as [string, string], sky: ['#8DB2E2', '#F0C3C0'] as [string, string],
  glass: 'rgba(255,253,248,.82)', path: 'rgba(150,86,20,.62)', /** A day not yet lit is only a rim. It is drawn at a little over half its size. `lit` is the path to tomorrow once today's light has gone on, and `next` is tomorrow's rim then. */ ahead: { fill: '#FFFFFF', rim: '0 0 0 3px rgba(150,86,20,.8), 0 0 10px rgba(120,60,20,.34)', lit: '#C87414', next: '0 0 0 3.5px rgba(214,130,24,1), 0 0 20px 7px rgba(255,190,80,.75)' }, veil: 'rgba(255,253,248,.46)', behind: '#F8D5C4',
};
export type Theme = typeof LIGHT;
export const DARK: Theme = {
  dark: true, paper: '#120E15', paper0: 'rgba(18,14,21,0)', ink: '#F5F0EB', soft: '#CFC6BC', prompt: '#CFC6BC', line: 'rgba(245,240,235,.16)',
  fill: '#C8A55C', accent: '#D8B76E', kept: 'rgba(214,150,60,.26)', ring: 'rgba(245,240,235,.3)',
  glow: '255,214,140', onFill: '#1C1710',
  gold: ['#F0CF8B', '#D59F49'], goldEdge: 'inset 0 1px 0 rgba(255,250,230,.55)', goldFall: '0 10px 44px -4px rgba(255,160,60,.34)',
  lamp: ['#FFFDF2', '#F0A94A'], sky: ['#232B52', '#7A4E58'], glass: 'rgba(48,42,46,.82)', path: 'rgba(245,240,235,.85)', ahead: { fill: 'rgba(245,240,235,0)', rim: '0 0 0 2.5px rgba(245,240,235,.82)', lit: '#F2AC3C', next: '0 0 0 3px rgba(242,176,72,1), 0 0 20px 7px rgba(255,190,80,.5)' }, veil: 'rgba(18,14,21,.34)', behind: '#1D1D39',
};
/** The theme's own light, as strong as `a`. */
export const lightOf = (theme: Theme, a: number) => `rgba(${theme.glow},${a})`;
/** Light itself: the bright point on a kept verse, the glint on gold, and the warmth under a finger. */
export const SPARK = { point: '#FFFBEA', flight: '#F2AC3C', glint: 'rgba(255,253,240,.26)', touch: 'rgba(255,252,238,.5)' };
/** Everything that shines or casts a shade. Nothing glows that isn't here. */
export const GLOW = {
  /** Around a finished day, and a kept verse's lamp. */
  lamp: '0 0 6px rgba(255,190,80,.9), 0 0 22px 3px rgba(240,150,40,.45)',
  kindled: '0 0 40px 16px rgba(255,205,100,.85)',
  point: '0 0 10px 3px rgba(255,214,120,.95), 0 0 26px 10px rgba(255,190,80,.5)',
  flight: '0 0 8px 2px rgba(244,172,60,.75), 0 0 22px 7px rgba(255,190,80,.45)',
  knob: '0 0 0 1px rgba(150,90,10,.25), 0 0 18px 4px rgba(255,190,80,.7)',
  glint: '0 0 26px 12px rgba(255,253,240,.3)',
  touch: '0 0 34px 26px rgba(255,250,230,.6)',
  tool: '0 6px 20px rgba(60,40,20,.12)',
  button: (theme: Theme) => `0 0 44px 10px ${lightOf(theme, 0.62)}`,
  /** The light behind a line of a kept verse, `h` tall. It has no edge. */
  kept: (h: number, color: string) => `0 0 ${Math.round(h * 0.5)}px ${Math.round(h * 0.26)}px ${color}`,
};
/** Under a lifted page in the dark, where there is no paper to show an edge. */
export const UNDER = ['rgba(10,10,10,0)', 'rgba(10,8,8,.38)'] as const;
/** The hour before dawn, in the light theme: a page and its ink under the stars. */
const DUSK: Theme = { ...DARK, paper: '#231C38', paper0: 'rgba(35,28,56,0)', glass: 'rgba(58,56,92,.82)' };
/** The edge of the light as it comes up the page: the night's paper, then plum, then rose, then the morning itself. On a phone the sun comes up the page with it, and `disc` and `glow` are that sun. */
const SUNRISE = { first: '#2A213F', disc: '#FFFDF6', /** And its color once it carries a kept verse. */ gold: ['#FCDD90', '#F4B044'] as [string, string], glow: '0 0 22px 12px rgba(255,251,238,.95), 0 0 70px 40px rgba(255,236,200,.62), 0 0 110px 62px rgba(255,206,160,.32), 0 -40px 110px 100px rgba(196,112,118,.5)', plum: '#4C3358', rose: 'rgba(226,150,146,.8)', rose0: 'rgba(240,170,140,0)', skyPlum: '#58405F', skyRose: '#DBA39A' };
/** In the dark theme it comes as embers. Only the sun itself is bright, and it goes out of sight behind the words. */
const EMBERS: typeof SUNRISE = { first: '#1A121E', disc: '#F0C092', gold: ['#FAD68A', '#EFA840'], glow: '0 0 26px 4px rgba(226,150,98,.55), 0 0 44px 24px rgba(168,94,60,.5), 0 0 110px 70px rgba(134,72,52,.4), 0 -64px 90px 50px rgba(92,48,58,.6)', plum: '#33202F', rose: 'rgba(120,62,50,.78)', rose0: 'rgba(108,54,44,0)', skyPlum: '#3A2432', skyRose: '#8A4A3C' };
/** The dark theme's morning: the page is warm, and still dark. */
const DAWN: Theme = { ...DARK, paper: '#44273A', paper0: 'rgba(68,39,58,0)' };
export type Sunrise = typeof SUNRISE;
export const sunriseOf = (theme: Theme): Sunrise => (theme.dark ? EMBERS : SUNRISE);
/** The morning's warmth on a dark page: the sun's light coming up it from below. It lies over the words, so any stronger and a gold reference falls under 4.5 to 1. */
export const WARMTH = ['rgba(206,104,74,0)', 'rgba(206,104,74,.24)'] as const;
export const morningOf = (theme: Theme): Theme => (theme.dark ? DAWN : theme);
/** A color as red, green and blue from 0 to 1, for the sky's own drawing. */
export const light3 = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
export const nightOf = (theme: Theme): Theme => (theme.dark ? theme : DUSK);
/** The hour's or the phone's own, until the reader picks one. */
export const useTheme = (picked: boolean | null, late: boolean): Theme => { const phone = useColorScheme() === 'dark'; return (picked ?? (late || phone)) ? DARK : LIGHT; };
