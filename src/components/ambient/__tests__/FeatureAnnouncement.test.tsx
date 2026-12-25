import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { FeatureAnnouncement } from '../FeatureAnnouncement';
import {
  FEATURE_ANNOUNCEMENT_CATALOG,
  FEATURE_ANNOUNCEMENTS_KEY,
  hasSeenAnnouncement,
  listPendingAnnouncementPages,
} from '@/lib/feature-announcements';

const mockValues = new Map<string, string>();

jest.mock('@/lib/mmkv-storage', () => ({
  mmkvStorage: {
    getItem: (name: string) => mockValues.get(name) ?? null,
    setItem: (name: string, value: string) => {
      mockValues.set(name, value);
    },
    removeItem: (name: string) => {
      mockValues.delete(name);
    },
  },
}));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    colors: {
      background: '#0a0a0a',
      backgroundElevated: '#141210',
      text: '#f5f0eb',
      textMuted: '#aaa',
      accent: '#c8a55c',
      border: '#333',
      borderStrong: '#444',
    },
  }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 40, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('react-native-gesture-handler', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const gesture: Record<string, unknown> = {};
  for (const method of ['activeOffsetY', 'failOffsetX', 'onStart', 'onUpdate', 'onEnd']) gesture[method] = () => gesture;
  return {
    Gesture: { Pan: () => gesture },
    GestureDetector: ({ children }: { children: React.ReactNode }) => children,
    GestureHandlerRootView: View,
  };
});
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: { View },
    Easing: { bezier: () => 'bezier', in: () => 'in', out: () => 'out', inOut: () => 'inOut', cubic: 'cubic' },
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: (factory: () => unknown) => factory(),
  };
});
jest.mock('@/components/icons', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { XIcon: View };
});

const pages = ['First', 'Second', 'Third'].map((title) => ({ id: `${title}-v1`, title, body: `${title} body.` }));
const shipped = [...FEATURE_ANNOUNCEMENT_CATALOG];

function show(shown = pages) {
  const onClose = jest.fn();
  render(<FeatureAnnouncement visible pages={shown} onClose={onClose} />);
  return onClose;
}

describe('feature announcement sequence', () => {
  beforeEach(() => {
    mockValues.clear();
    FEATURE_ANNOUNCEMENT_CATALOG.splice(0, Infinity, ...pages);
  });
  afterAll(() => {
    FEATURE_ANNOUNCEMENT_CATALOG.splice(0, Infinity, ...shipped);
  });

  it('records each page as seen when it shows, and ends on Done', () => {
    const onClose = show();
    expect(screen.getByLabelText('Page 1 of 3')).toBeTruthy();
    expect(screen.getByText('First body.')).toBeTruthy();
    expect(hasSeenAnnouncement('First-v1')).toBe(true);
    expect(hasSeenAnnouncement('Second-v1')).toBe(false);
    fireEvent.press(screen.getByLabelText('Next'));
    expect(screen.getByLabelText('Page 2 of 3')).toBeTruthy();
    expect(hasSeenAnnouncement('Second-v1')).toBe(true);
    fireEvent.press(screen.getByLabelText('Next'));
    fireEvent.press(screen.getByLabelText('Done'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(listPendingAnnouncementPages()).toEqual([]);
  });

  it('settles the pages left when it closes early', () => {
    const onClose = show();
    fireEvent.press(screen.getByLabelText('Close announcement'));
    expect(onClose).toHaveBeenCalledTimes(1);
    const stored = JSON.parse(mockValues.get(FEATURE_ANNOUNCEMENTS_KEY) ?? '{}');
    expect(stored['First-v1'].status).toBe('seen');
    expect(stored['Second-v1'].status).toBe('dismissed');
    expect(stored['Third-v1'].status).toBe('dismissed');
  });

  it('counts no pages when there is only one', () => {
    show(pages.slice(0, 1));
    expect(screen.queryByLabelText('Page 1 of 1')).toBeNull();
    expect(screen.getByLabelText('Done')).toBeTruthy();
  });
});
