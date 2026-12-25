import { fireEvent, render } from '@testing-library/react-native';
import { SoundEffectsRow } from '../SoundEffectsSection';

let mockIPad = false;
let mockTouch = true;
const mockSetTouch = jest.fn();
const mockSetSound = jest.fn();
jest.mock('@/lib/adaptive-layout', () => ({ onIPad: () => mockIPad }));
jest.mock('@/lib/touch-setting', () => ({ isTouchEnabled: () => mockTouch, setTouchEnabled: (next: boolean) => mockSetTouch(next) }));
jest.mock('@/lib/success-cues', () => ({ getSoundEffectsEnabled: () => true, setSoundEffectsEnabled: (next: boolean) => mockSetSound(next) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: false, colors: { text: '#111', textMuted: '#666', border: '#ddd', accent: '#a80' } }) }));
jest.mock('@/components/icons', () => ({ SpeakerHighIcon: () => null, VibrateIcon: () => null }));
jest.mock('../SettingsRow', () => ({ SettingsIcon: () => null }));

beforeEach(() => { mockIPad = false; mockTouch = true; jest.clearAllMocks(); });

it('switches vibration by itself, apart from the sound', () => {
  mockTouch = false;
  const { getByLabelText, getByText } = render(<SoundEffectsRow />);
  expect(getByText('For the light, a new reading and a finished day')).toBeTruthy();
  expect(getByLabelText('Vibration').props.value).toBe(false);
  fireEvent(getByLabelText('Vibration'), 'valueChange', true);
  expect(mockSetTouch).toHaveBeenCalledWith(true);
  expect(mockSetSound).not.toHaveBeenCalled();
  expect(getByLabelText('Vibration').props.value).toBe(true);
});

it('offers no vibration on an iPad, which has none', () => {
  mockIPad = true;
  const { queryByLabelText } = render(<SoundEffectsRow />);
  expect(queryByLabelText('Vibration')).toBeNull();
  expect(queryByLabelText('Sound effects')).toBeTruthy();
});
