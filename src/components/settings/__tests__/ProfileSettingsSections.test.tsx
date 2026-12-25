import React from 'react';
import { Alert, Linking } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

let mockPolicy = 'granted';
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockDismissAll = jest.fn();
const mockReset = jest.fn();
const mockRestore = jest.fn();

jest.mock('react-native-reanimated', () => ({ __esModule: true, default: { View: jest.requireActual('react-native').View }, FadeIn: { duration: () => ({ easing: () => undefined }) }, useReducedMotion: () => true }));
jest.mock('@/constants/animations', () => ({ Duration: {}, Ease: {} }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, replace: mockReplace, dismissAll: mockDismissAll }) }));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.2.3' }));
jest.mock('@/lib/push-notification-helpers', () => ({ LEGAL_LINKS: { privacy: 'https://example.com/privacy', terms: 'https://example.com/terms' } }));
jest.mock('@/lib/haptics', () => ({ Touch: { warning: jest.fn(), press: jest.fn(), tap: jest.fn(), select: jest.fn(), error: jest.fn(), success: jest.fn() } }));
jest.mock('react-native-gesture-handler', () => ({ TouchableOpacity: jest.requireActual('react-native').TouchableOpacity }));
jest.mock('@/components/icons', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: new Proxy({}, { get: () => '#888888' }) }) }));
jest.mock('@/components/ui/Sheet', () => ({
  Sheet: ({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: (dismiss: () => void) => React.ReactNode }) => (visible ? children(onClose) : null),
}));
jest.mock('@/lib/full-reset', () => ({ performFullLocalReset: () => mockReset() }));
jest.mock('@/lib/logger', () => ({ logger: { warn: jest.fn(), log: jest.fn() } }));
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => mockPolicy }));
jest.mock('@/lib/revenuecatClient', () => ({ restorePurchases: () => mockRestore() }));
jest.mock('@/components/PremiumFeatureSheet', () => ({ PremiumFeatureSheet: () => null }));

function mockSection(name: string) {
  const { Text } = jest.requireActual('react-native');
  return function Section() { return <Text accessibilityRole="header">{name}</Text>; };
}
jest.mock('@/components/settings/PersonalContextSection', () => ({ PersonalContextSection: mockSection('Your readings') }));
jest.mock('@/components/settings/RemindersSection', () => ({ RemindersSection: mockSection('Reminders') }));
jest.mock('@/components/settings/NewsRow', () => ({ NewsRow: () => null }));
let mockCanAnnounce = false;
jest.mock('@/hooks/useCanAnnounce', () => ({ useCanAnnounce: () => mockCanAnnounce }));
jest.mock('@/components/settings/CompanionPersonalitySection', () => ({ CompanionPersonalitySection: mockSection('Companion') }));
jest.mock('@/components/settings/WritingStyleSection', () => ({ WritingStyleRows: () => null }));
jest.mock('@/components/settings/AppearanceSection', () => ({ AppearanceSection: mockSection('Look and sound') }));
jest.mock('@/components/settings/SoundEffectsSection', () => ({ SoundEffectsRow: () => null }));
jest.mock('@/components/settings/SupportSection', () => ({ SupportSection: mockSection('Support') }));
jest.mock('@/components/settings/QaToolsSection', () => ({ QaToolsSection: () => {
  const { SettingsSectionHeader } = jest.requireActual('../SettingsSectionHeader');
  return <SettingsSectionHeader label="QA Tools" />;
} }));

const mockUpdateUser = jest.fn();
jest.mock('@/lib/store', () => ({ useUnfoldStore: (select: (state: unknown) => unknown) => select({ updateUser: mockUpdateUser }) }));

import { ProfileSettingsSections } from '../ProfileSettingsSections';

describe('ProfileSettingsSections', () => {
  beforeEach(() => { mockPolicy = 'granted'; mockPush.mockClear(); mockUpdateUser.mockClear(); });

  it('puts what shapes the reading first and help and data last', () => {
    render(<ProfileSettingsSections />);
    expect(screen.getAllByRole('header').map((node) => node.props.children)).toEqual([
      'Your readings', 'Companion', 'Reminders', 'Look and sound', 'Premium', 'Support', 'QA Tools', 'Your data',
    ]);
  });

  it('keeps the subscription and gifts together', () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    render(<ProfileSettingsSections />);
    fireEvent.press(screen.getByLabelText('Manage subscription'));
    expect(open).toHaveBeenCalledWith('https://apps.apple.com/account/subscriptions');
    fireEvent.press(screen.getByLabelText('Gifts'));
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/(you)/gifts');
  });

  it('shows the row that writes to readers only on the owner’s phone', () => {
    const view = render(<ProfileSettingsSections />);
    expect(screen.queryByLabelText('Send a notification')).toBeNull();
    mockCanAnnounce = true;
    view.rerender(<ProfileSettingsSections only="support" />);
    fireEvent.press(screen.getByLabelText('Send a notification'));
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/(you)/announce');
    mockCanAnnounce = false;
  });

  it('keeps the privacy policy and terms with what the reader owns', () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    render(<ProfileSettingsSections />);
    fireEvent.press(screen.getByLabelText('Privacy Policy'));
    fireEvent.press(screen.getByLabelText('Terms of Use'));
    expect(open).toHaveBeenCalledWith('https://example.com/privacy');
    expect(open).toHaveBeenCalledWith('https://example.com/terms');
  });

  it('tells the page where each group a door leads to is', () => {
    const onSectionLayout = jest.fn(() => jest.fn());
    render(<ProfileSettingsSections onSectionLayout={onSectionLayout} />);
    for (const section of ['readings', 'companion', 'reminders', 'appearance', 'premium', 'support', 'data']) {
      expect(onSectionLayout).toHaveBeenCalledWith(section);
    }
  });

  it('has no subscription to manage without premium', () => {
    mockPolicy = 'denied';
    render(<ProfileSettingsSections />);
    expect(screen.queryByLabelText('Manage subscription')).toBeNull();
    expect(screen.getByLabelText('Gifts')).toBeTruthy();
  });

  it('offers both ways while it is not known if the reader has Premium', () => {
    mockPolicy = 'unknown';
    render(<ProfileSettingsSections only="premium" />);
    expect(screen.getByLabelText('Manage subscription')).toBeTruthy();
    expect(screen.getByLabelText('Restore purchases')).toBeTruthy();
  });

  it('says so when a restore breaks off', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockPolicy = 'denied';
    mockRestore.mockRejectedValue(new Error('offline'));
    render(<ProfileSettingsSections only="premium" />);
    await act(async () => { fireEvent.press(screen.getByTestId('restore-purchases')); });
    expect(alert).toHaveBeenCalledWith('Restore didn’t work. Try again.');
    alert.mockRestore();
  });

  it('shows one group by itself, and leaves its name to the page', () => {
    render(<ProfileSettingsSections only="premium" />);
    expect(screen.queryAllByRole('header')).toEqual([]);
    expect(screen.getByLabelText('Manage subscription')).toBeTruthy();
    expect(screen.queryByLabelText('Privacy Policy')).toBeNull();
    expect(screen.queryByText(/^Version/)).toBeNull();
  });

  it('keeps the test tools and the version where help is', () => {
    render(<ProfileSettingsSections only="support" />);
    expect(screen.getAllByRole('header').map((node) => node.props.children)).toEqual(['Support', 'QA Tools']);
    expect(screen.getByText(/^Version/)).toBeTruthy();
  });

  it('leads from the reminders to the streak', () => {
    render(<ProfileSettingsSections only="reminders" />);
    fireEvent.press(screen.getByLabelText('Your streak'));
    expect(mockPush).toHaveBeenCalledWith('/streak-settings');
  });

  it.each([
    ['says when Premium is back', { ok: true, data: { entitlements: { active: { 'Unfold Premium': {} } } } }, 'Premium is back'],
    ['says when there is nothing to restore', { ok: true, data: { entitlements: { active: {} } } }, 'No subscription found'],
    ['says when it did not work', { ok: false, reason: 'sdk_error' }, 'Restore didn’t work. Try again.'],
  ])('restores purchases, and %s', async (_name, result, words) => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockPolicy = 'denied';
    mockRestore.mockResolvedValue(result);
    render(<ProfileSettingsSections only="premium" />);
    await act(async () => { fireEvent.press(screen.getByTestId('restore-purchases')); });
    expect(alert).toHaveBeenCalledWith(words);
    // Premium opens at once, and only when it is really back.
    expect(mockUpdateUser.mock.calls).toEqual(words === 'Premium is back' ? [[{ isPremium: true }]] : []);
    alert.mockRestore();
  });

  describe('erasing everything', () => {
    let alert: jest.SpyInstance;
    const lastAlert = () => alert.mock.calls[alert.mock.calls.length - 1];
    beforeEach(() => {
      jest.useFakeTimers();
      jest.clearAllMocks();
      alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
      mockReset.mockResolvedValue({ serverErase: { ok: true } });
    });
    afterEach(() => { jest.useRealTimers(); alert.mockRestore(); });

    const openSheet = () => { render(<ProfileSettingsSections />); fireEvent.press(screen.getByTestId('erase-everything')); };
    const goOn = () => { fireEvent.press(screen.getByTestId('erase-continue')); act(() => { jest.runOnlyPendingTimers(); }); };
    const confirm = async () => { await act(async () => { lastAlert()[2][1].onPress(); }); };

    it('says what goes and what stays, and keeps everything on the way out', () => {
      openSheet();
      expect(screen.getByText('Your journal, check-ins and companion chats')).toBeTruthy();
      expect(screen.getByText(/^Your subscription\. Restore it in Unfold/)).toBeTruthy();
      fireEvent.press(screen.getByTestId('erase-cancel'));
      act(() => { jest.runOnlyPendingTimers(); });
      expect(alert).not.toHaveBeenCalled();
      expect(mockReset).not.toHaveBeenCalled();
    });

    it('asks once more before anything is erased, then starts over', async () => {
      openSheet();
      goOn();
      expect(lastAlert()[0]).toBe('This can’t be undone');
      expect(mockReset).not.toHaveBeenCalled();
      await confirm();
      expect(mockReset).toHaveBeenCalledTimes(1);
      act(() => { jest.advanceTimersByTime(1000); });
      expect(mockReplace).toHaveBeenCalledWith('/');
      expect(alert).toHaveBeenCalledTimes(1);
    });

    it('says when the copy on the server may remain', async () => {
      mockReset.mockResolvedValue({ serverErase: { ok: false } });
      openSheet();
      goOn();
      await confirm();
      act(() => { jest.advanceTimersByTime(1000); });
      expect(lastAlert()[0]).toBe('Not fully erased');
    });

    it('shows that it is working, and offers another try when it fails', async () => {
      let fail: (error: Error) => void = () => undefined;
      mockReset.mockReturnValue(new Promise((_, reject) => { fail = reject; }));
      openSheet();
      goOn();
      await confirm();
      expect(screen.getByText('Erasing. Keep Unfold open')).toBeTruthy();
      expect(screen.getByTestId('erase-everything').props.accessibilityState).toMatchObject({ disabled: true, busy: true });
      await act(async () => { fail(new Error('storage')); });
      expect(lastAlert()[0]).toBe('That didn’t finish');
      expect(mockReplace).not.toHaveBeenCalled();
      expect(screen.getByText('From this phone and Unfold’s servers')).toBeTruthy();
    });
  });
});
