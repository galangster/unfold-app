import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { NoteDraftDock } from '@/components/navigation/NoteDraftDock';
import { useAmbientSoundChrome } from '@/lib/ambient-sound-chrome';
import { useFloatingFloor } from '@/lib/floating-floor';
import { useNoteDraftDock } from '@/lib/note-draft-dock';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }), useSegments: () => [], usePathname: () => '/' }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  Easing: new Proxy({}, { get: () => () => undefined }),
  useAnimatedStyle: (style: () => object) => style(),
  useSharedValue: (value: number) => ({ value }),
  withTiming: (value: number) => value,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }) }));
jest.mock('@/lib/arrive', () => ({ Arrive: { rise: () => undefined }, Leave: { drop: () => undefined } }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: false }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: { accent: '#D4A24C', text: '#F6EFE3', textMuted: '#B8AA96' } }) }));
jest.mock('@/components/icons', () => ({ BookOpenIcon: 'BookOpenIcon' }));
jest.mock('@/components/ui', () => ({ alpha: (color: string) => color }));
jest.mock('@/components/ui/AppText', () => ({ AppText: jest.requireActual('react-native').Text }));
jest.mock('@/components/ui/FloatingSurface', () => ({ FloatingSurface: jest.requireActual('react-native').View }));
jest.mock('@/components/ui/PressScale', () => ({ PressScale: jest.requireActual('react-native').Pressable }));
jest.mock('@/lib/journal-lock', () => ({ useJournalLock: () => false, isJournalLocked: () => false }));
jest.mock('@/hooks/useSideRail', () => ({ useTabBarContentHeight: () => 56 }));
jest.mock('@/hooks/useLampStand', () => ({ useLampRoom: () => 0 }));

describe('NoteDraftDock', () => {
  afterEach(() => act(() => {
    useAmbientSoundChrome.getState().setAsleep(false);
    useNoteDraftDock.getState().clearDraft();
  }));

  it('goes dark after goodnight but keeps its place, so the sky above it stays still', () => {
    useNoteDraftDock.getState().setDraft({ noteId: 'n', title: 'Sunday', preview: 'The father ran.', updatedAt: '' });
    render(<NoteDraftDock />);
    const card = () => screen.getByTestId('note-draft-dock', { includeHiddenElements: true });
    const light = () => (card().children[0] as ReturnType<typeof card>).props.style;
    expect(light()).toEqual({ opacity: 1 });
    fireEvent(card(), 'layout', { nativeEvent: { layout: { height: 62 } } });
    expect(useFloatingFloor.getState().note).toBe(62);
    expect(screen.getByLabelText('Restore minimized note')).toBeTruthy();

    act(() => useAmbientSoundChrome.getState().setAsleep(true));
    expect(useFloatingFloor.getState().note).toBe(62);
    expect(card().props.pointerEvents).toBe('none');
    expect(light()).toEqual({ opacity: 0 });
    expect(screen.queryByLabelText('Restore minimized note')).toBeNull();

    act(() => useAmbientSoundChrome.getState().setAsleep(false));
    expect(screen.getByLabelText('Restore minimized note')).toBeTruthy();
    expect(card().props.pointerEvents).toBe('box-none');
  });
});
