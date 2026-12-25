import React from 'react';
import { Alert } from 'react-native';
import { PersonalContextSection } from '../PersonalContextSection';
import { PERSONAL_CONTEXT_PENDING_SYNC_COPY } from '@/lib/support-clarity';
import { clearPersonalContextEdit } from '@/lib/personal-context-edit';

import renderer, { act, type ReactTestInstance } from 'react-test-renderer';

const mockUpdateUser = jest.fn();
const mockSync = jest.fn();

const profile = {
  aboutMe: 'I want to grow in patience.',
  name: 'Sam',
};

jest.mock('react-native-reanimated', () => ({ __esModule: true, default: { View: jest.requireActual('react-native').View }, FadeIn: { duration: () => ({ easing: () => undefined }) }, useReducedMotion: () => true }));
jest.mock('@/constants/animations', () => ({ Duration: {}, Ease: {} }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light' },
}));

jest.mock('react-native-gesture-handler', () => ({
  TouchableOpacity: require('react-native').TouchableOpacity,
}));

jest.mock('@/components/icons', () =>
  new Proxy({}, { get: (_target, prop) => (typeof prop === 'string' ? prop : undefined) }),
);

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    colors: {
      text: '#F5F0EB',
      textMuted: 'rgba(245,240,235,0.6)',
      textSubtle: 'rgba(245,240,235,0.4)',
      background: '#0B0A09',
      buttonBackground: 'rgba(245,240,235,0.08)',
      border: 'rgba(245,240,235,0.08)',
      inputBackground: '#141210',
      accent: '#C8A55C',
      error: '#E05A4F',
    },
    isDark: true,
  }),
}));

jest.mock('@/lib/store', () => ({
  useUnfoldStore: (selector: (state: Record<string, unknown>) => unknown) =>
    selector({
      user: profile,
      updateUser: (...args: unknown[]) => mockUpdateUser(...args),
    }),
}));

jest.mock('@/lib/user-profile-sync', () => ({
  syncUserProfileToBackend: (...args: unknown[]) => mockSync(...args),
}));

function findByTestId(node: ReactTestInstance, testID: string) {
  return node.findAll((item) => item.props.testID === testID)[0];
}

describe('PersonalContextSection', () => {
  beforeEach(() => {
    clearPersonalContextEdit();
    profile.aboutMe = 'I want to grow in patience.';
    mockUpdateUser.mockReset();
    mockSync.mockReset();
    mockSync.mockResolvedValue(undefined);
    mockUpdateUser.mockImplementation((updates: Partial<typeof profile>) => {
      Object.assign(profile, updates);
    });
  });

  it('asks before Cancel drops changes, commits Save locally first, and shows pending-sync after a network miss', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    let tree!: ReturnType<typeof renderer.create>;
    await act(async () => {
      tree = renderer.create(<PersonalContextSection />);
    });

    await act(async () => {
      findByTestId(tree.root, 'personal-context-toggle').props.onPress();
    });

    await act(async () => {
      findByTestId(tree.root, 'personal-context-about-me').props.onChangeText(
        `${profile.aboutMe} Also parenting.`,
      );
    });
    expect(mockUpdateUser).not.toHaveBeenCalled();

    await act(async () => {
      findByTestId(tree.root, 'personal-context-cancel').props.onPress();
    });
    // Changes are never dropped without asking; the row at the top asks too.
    expect(findByTestId(tree.root, 'personal-context-about-me')).toBeTruthy();
    await act(async () => {
      findByTestId(tree.root, 'personal-context-toggle').props.onPress();
    });
    expect(alertSpy).toHaveBeenCalledTimes(2);
    const discard = alertSpy.mock.calls[1][2]?.find((button) => button.text === 'Discard');
    await act(async () => {
      discard?.onPress?.();
    });
    expect(mockUpdateUser).not.toHaveBeenCalled();
    expect(findByTestId(tree.root, 'personal-context-about-me')).toBeUndefined();

    await act(async () => {
      findByTestId(tree.root, 'personal-context-toggle').props.onPress();
    });
    expect(findByTestId(tree.root, 'personal-context-about-me').props.value).toBe(profile.aboutMe);

    const nextAboutMe = `${profile.aboutMe} Also parenting.`;
    await act(async () => {
      findByTestId(tree.root, 'personal-context-about-me').props.onChangeText(nextAboutMe);
    });

    mockSync.mockRejectedValueOnce(new Error('offline'));
    await act(async () => {
      await findByTestId(tree.root, 'personal-context-save').props.onPress();
    });
    expect(mockUpdateUser).toHaveBeenCalledWith({ aboutMe: nextAboutMe });
    expect(findByTestId(tree.root, 'personal-context-about-me')).toBeUndefined();
    expect(findByTestId(tree.root, 'personal-context-pending-sync').props.children).toBe(
      PERSONAL_CONTEXT_PENDING_SYNC_COPY,
    );
  });

  it('keeps what was typed when the reader opens another group or turns the iPad, until everything is erased', async () => {
    let tree!: ReturnType<typeof renderer.create>;
    await act(async () => { tree = renderer.create(<PersonalContextSection />); });
    await act(async () => { findByTestId(tree.root, 'personal-context-toggle').props.onPress(); });
    await act(async () => { findByTestId(tree.root, 'personal-context-about-me').props.onChangeText('Half a thought'); });
    await act(async () => { tree.unmount(); });

    await act(async () => { tree = renderer.create(<PersonalContextSection />); });
    expect(findByTestId(tree.root, 'personal-context-about-me').props.value).toBe('Half a thought');
    expect(mockUpdateUser).not.toHaveBeenCalled();

    await act(async () => { clearPersonalContextEdit(); });
    expect(findByTestId(tree.root, 'personal-context-about-me')).toBeUndefined();
  });

  it('does not close over words typed after the reader left a save and came back', async () => {
    let release!: () => void;
    mockSync.mockImplementation(() => new Promise<void>((resolve) => { release = resolve; }));
    let tree!: ReturnType<typeof renderer.create>;
    await act(async () => { tree = renderer.create(<PersonalContextSection />); });
    await act(async () => { findByTestId(tree.root, 'personal-context-toggle').props.onPress(); });
    await act(async () => { findByTestId(tree.root, 'personal-context-about-me').props.onChangeText('One'); });
    await act(async () => { void findByTestId(tree.root, 'personal-context-save').props.onPress(); });
    await act(async () => { tree.unmount(); });

    await act(async () => { tree = renderer.create(<PersonalContextSection />); });
    await act(async () => { findByTestId(tree.root, 'personal-context-about-me').props.onChangeText('One and two'); });
    await act(async () => { release(); });
    expect(findByTestId(tree.root, 'personal-context-about-me').props.value).toBe('One and two');
  });

  it('disables the accordion and inputs while Save is pending', async () => {
    let release!: (value?: unknown) => void;
    mockSync.mockImplementation(() => new Promise((resolve) => {
      release = resolve;
    }));

    let tree!: ReturnType<typeof renderer.create>;
    await act(async () => {
      tree = renderer.create(<PersonalContextSection />);
    });

    await act(async () => {
      findByTestId(tree.root, 'personal-context-toggle').props.onPress();
    });
    await act(async () => {
      findByTestId(tree.root, 'personal-context-about-me').props.onChangeText(
        `${profile.aboutMe} Also parenting.`,
      );
    });

    let savePromise: Promise<void> = Promise.resolve();
    await act(async () => {
      savePromise = findByTestId(tree.root, 'personal-context-save').props.onPress();
    });

    expect(mockUpdateUser).toHaveBeenCalled();
    expect(findByTestId(tree.root, 'personal-context-toggle').props.disabled).toBe(true);
    expect(findByTestId(tree.root, 'personal-context-about-me').props.editable).toBe(false);
    expect(findByTestId(tree.root, 'personal-context-cancel').props.disabled).toBe(true);

    await act(async () => {
      release();
      await savePromise;
    });
  });
});
