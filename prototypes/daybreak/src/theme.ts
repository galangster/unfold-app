import { useColorScheme } from 'react-native';

export const LIGHT = {
  dark: false, paper: '#FAF7F2', paper0: 'rgba(250,247,242,0)', ink: '#1C1710', soft: '#5A5145', line: 'rgba(28,23,16,.14)',
  fill: '#DCB158', accent: '#6B5524', kept: 'rgba(230,178,72,.42)', field: 'rgba(255,255,255,.72)', ring: 'rgba(28,23,16,.26)',
  glow: '255,190,80', bead: '#E2A32E', beadEdge: '#FFE9A8', onFill: '#1C1710',
  gold: ['#F7D591', '#E6B258'] as [string, string], goldEdge: 'inset 0 1px 0 rgba(255,255,255,.5), 0 1px 2px rgba(120,70,10,.2), 0 12px 32px -6px rgba(214,140,40,.45)',
  lamp: ['#FFE7A0', '#EE9A28'] as [string, string], mote: 'rgba(28,23,16,.34)',
};
export type Theme = typeof LIGHT;
export const DARK: Theme = {
  dark: true, paper: '#0A0A0A', paper0: 'rgba(10,10,10,0)', ink: '#F5F0EB', soft: '#CFC6BC', line: 'rgba(245,240,235,.16)',
  fill: '#C8A55C', accent: '#D8B76E', kept: 'rgba(200,160,80,.36)', field: 'rgba(23,20,18,.72)', ring: 'rgba(245,240,235,.3)',
  glow: '255,214,140', bead: '#C8A55C', beadEdge: '#FFFAF0', onFill: '#1C1710',
  gold: ['#F0CF8B', '#D59F49'], goldEdge: 'inset 0 1px 0 rgba(255,250,230,.55), 0 10px 44px -4px rgba(255,160,60,.34)',
  lamp: ['#FFFDF2', '#F0A94A'], mote: 'rgba(245,240,235,.34)',
};
/** The phone's own setting, until the reader picks one. */
export const useTheme = (picked: boolean | null): Theme => { const phone = useColorScheme() === 'dark'; return (picked ?? phone) ? DARK : LIGHT; };

export const F = {
  title: 'PPEditorialNew-Light',
  read: 'SourceSerifPro_400Regular',
  ui: 'Inter_400Regular',
  uiMedium: 'Inter_500Medium',
  uiBold: 'Inter_600SemiBold',
};
