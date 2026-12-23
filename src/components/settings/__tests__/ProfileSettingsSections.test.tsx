import React from 'react';
import { Linking } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

let mockPolicy = 'granted';
const mockPush = jest.fn();

jest.mock('react-native-reanimated', () => ({ __esModule: true, default: { View: jest.requireActual('react-native').View }, FadeIn: { duration: () => ({ easing: () => undefined }) }, useReducedMotion: () => true }));
jest.mock('@/constants/animations', () => ({ Duration: {}, Ease: {} }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.2.3' }));
jest.mock('@/lib/push-notification-helpers', () => ({ LEGAL_LINKS: { privacy: 'https://example.com/privacy', terms: 'https://example.com/terms' } }));
jest.mock('expo-haptics', () => ({}));
jest.mock('react-native-gesture-handler', () => ({ TouchableOpacity: jest.requireActual('react-native').TouchableOpacity }));
jest.mock('@/components/icons', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: new Proxy({}, { get: () => '#888888' }) }) }));
jest.mock('@/lib/full-reset', () => ({ performFullLocalReset: jest.fn() }));
jest.mock('@/hooks/usePremiumAccessPolicy', () => ({ usePremiumAccessPolicy: () => mockPolicy }));
jest.mock('@/components/PremiumFeatureSheet', () => ({ PremiumFeatureSheet: () => null }));
jest.mock('@/components/settings/settings-section-scroll', () => ({ useSettingsSectionScroll: jest.fn() }));

function mockSection(name: string) {
  const { Text } = jest.requireActual('react-native');
  return function Section() { return <Text accessibilityRole="header">{name}</Text>; };
}
jest.mock('@/components/settings/PersonalContextSection', () => ({ PersonalContextSection: mockSection('Your readings') }));
jest.mock('@/components/settings/RemindersSection', () => ({ RemindersSection: mockSection('Reminders') }));
jest.mock('@/components/settings/CompanionPersonalitySection', () => ({ CompanionPersonalitySection: mockSection('Companion') }));
jest.mock('@/components/settings/WritingStyleSection', () => ({ WritingStyleRows: () => null }));
jest.mock('@/components/settings/AppearanceSection', () => ({ AppearanceSection: mockSection('Preferences') }));
jest.mock('@/components/settings/SoundEffectsSection', () => ({ SoundEffectsRow: () => null }));
jest.mock('@/components/settings/SupportSection', () => ({ SupportSection: mockSection('Support') }));
jest.mock('@/components/settings/QaToolsSection', () => ({ QaToolsSection: () => null }));

import { ProfileSettingsSections } from '../ProfileSettingsSections';

describe('ProfileSettingsSections', () => {
  beforeEach(() => { mockPolicy = 'granted'; mockPush.mockClear(); });

  it('puts what shapes the reading first and help and data last', () => {
    render(<ProfileSettingsSections />);
    expect(screen.getAllByRole('header').map((node) => node.props.children)).toEqual([
      'Your readings', 'Companion', 'Reminders', 'Preferences', 'Premium', 'Support', 'Data',
    ]);
  });

  it('keeps the subscription and gifts together', () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    render(<ProfileSettingsSections />);
    fireEvent.press(screen.getByLabelText('Manage subscription'));
    expect(open).toHaveBeenCalledWith('https://apps.apple.com/account/subscriptions');
    fireEvent.press(screen.getByLabelText('Gift a year of Unfold'));
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/(you)/gifts');
  });

  it('keeps the privacy policy and terms at the foot of the page', () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    render(<ProfileSettingsSections />);
    fireEvent.press(screen.getByLabelText('Privacy Policy'));
    fireEvent.press(screen.getByLabelText('Terms of Use'));
    expect(open).toHaveBeenCalledWith('https://example.com/privacy');
    expect(open).toHaveBeenCalledWith('https://example.com/terms');
  });

  it('has no subscription to manage without premium', () => {
    mockPolicy = 'denied';
    render(<ProfileSettingsSections />);
    expect(screen.queryByLabelText('Manage subscription')).toBeNull();
    expect(screen.getByLabelText('Gift a year of Unfold')).toBeTruthy();
  });
});
