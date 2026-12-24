import { Linking } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import BibleTranslationsScreen from '@/app/(tabs)/(you)/bible-translations';
import { labelReference } from '../bible-translations';

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ isDark: true, colors: jest.requireActual('@/constants/colors').DarkColors }),
}));
jest.mock('react-native-gesture-handler', () => ({ TouchableOpacity: jest.requireActual('react-native').TouchableOpacity }));
jest.mock('@/hooks/useGuardedBack', () => ({ useGuardedBack: () => jest.fn() }));

describe('Bible translations', () => {
  it('shows each Bible’s full notice', () => {
    render(<BibleTranslationsScreen />);
    // The publisher's wording. Change it only when berean.bible does.
    expect(screen.getByText('The Holy Bible, Berean Standard Bible, BSB is produced in cooperation with Bible Hub, Discovery Bible, OpenBible.com, and the Berean Bible Translation Committee. This text of God’s Word has been dedicated to the public domain.')).toBeTruthy();
    expect(screen.getByText('King James Version (KJV)')).toBeTruthy();
    expect(screen.getByText('World English Bible (WEB)')).toBeTruthy();
  });

  it('opens a publisher’s page', () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    render(<BibleTranslationsScreen />);
    fireEvent.press(screen.getByLabelText('berean.bible'));
    expect(open).toHaveBeenCalledWith('https://berean.bible');
  });

  it('labels a reference only with a known translation', () => {
    expect(labelReference('Psalm 23:1', 'web')).toBe('Psalm 23:1 WEB');
    expect(labelReference('Psalm 23:1', undefined)).toBe('Psalm 23:1');
    expect(labelReference('', 'BSB')).toBe('');
  });
});
