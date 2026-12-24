import React from 'react';
import { Image, Text } from 'react-native';
import { ProfileAvatar } from '../ProfileAvatar';

const renderer = require('react-test-renderer');
const { act } = renderer;
const ImagePicker = jest.requireMock('expo-image-picker') as { launchImageLibraryAsync: jest.Mock };

const mockUpdateUser = jest.fn();
const mockStoreState = {
  user: {
    name: 'Nick',
    profilePicture: 'file:///missing-avatar.jpg',
  },
  updateUser: mockUpdateUser,
};

jest.mock('@/lib/store', () => ({
  useUnfoldStore: (selector: (state: typeof mockStoreState) => unknown) => selector(mockStoreState),
}));

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    colors: {
      accent: '#C8A55C',
      background: '#111111',
    },
  }),
}));

jest.mock('@/components/ui', () => ({
  alpha: (_color: string, opacity: number) => `rgba(0,0,0,${opacity})`,
}));

// expo-image ships untranspiled TS and pulls in expo-modules-core native
// globals, so stub the component the same way the other Expo modules are
// stubbed here.
jest.mock('expo-image', () => ({
  Image: 'ExpoImage',
}));

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(),
  MediaTypeOptions: { Images: 'Images' },
}));

jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: jest.fn(),
  SaveFormat: { JPEG: 'jpeg' },
}));

const mockCopyAsync = jest.fn();
const mockDeleteAsync = jest.fn();
const mockGetInfoAsync = jest.fn(async (uri: string) => ({ exists: uri.includes('missing-avatar') ? true : false }));

jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///documents/',
  copyAsync: (from: object) => mockCopyAsync(from),
  deleteAsync: (uri: string) => mockDeleteAsync(uri),
  getInfoAsync: (uri: string) => mockGetInfoAsync(uri),
}));

jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(),
  impactAsync: jest.fn(),
  NotificationFeedbackType: { Success: 'success' },
  ImpactFeedbackStyle: { Light: 'light' },
}));

jest.mock('phosphor-react-native', () => ({
  CameraIcon: () => null,
  ImageIcon: () => null,
  TrashIcon: () => null,
}));

jest.mock('@/components/ui/ActionSheet', () => ({ ActionSheet: 'ActionSheet' }));

describe('ProfileAvatar', () => {
  beforeEach(() => {
    mockUpdateUser.mockClear();
    mockCopyAsync.mockClear();
    mockDeleteAsync.mockClear();
    mockGetInfoAsync.mockClear();
    mockGetInfoAsync.mockImplementation(async (uri: string) => ({ exists: uri.includes('missing-avatar') }));
    mockStoreState.user.name = 'Nick';
    mockStoreState.user.profilePicture = 'file:///missing-avatar.jpg';
  });

  it('falls back to the user initial and clears stored photo when no valid avatar file exists', async () => {
    mockStoreState.user.profilePicture = 'file:///missing-avatar.jpg';
    mockGetInfoAsync.mockImplementation(async () => ({ exists: false }));

    let tree: any;
    await act(async () => {
      tree = renderer.create(<ProfileAvatar size={80} editable />);
      await Promise.resolve();
    });

    const fallbackText = tree.root.findByType(Text);
    expect(fallbackText.props.children).toBe('N');
    expect(mockUpdateUser).toHaveBeenCalledWith({ profilePicture: null });
  });

  describe('changing the picture', () => {
    const open = async (exists: boolean) => {
      mockGetInfoAsync.mockImplementation(async () => ({ exists }));
      let tree: any;
      await act(async () => { tree = renderer.create(<ProfileAvatar size={80} editable />); });
      const press = () => act(async () => { tree.root.findAll((n: any) => n.props.accessibilityLabel === 'Change profile picture' && n.props.onPress)[0].props.onPress(); });
      const sheet = () => tree.root.findByType('ActionSheet').props;
      return { press, sheet };
    };

    it('goes straight to the photos when there is no picture yet', async () => {
      const { press, sheet } = await open(false);
      let close: (result: object) => void = () => undefined;
      ImagePicker.launchImageLibraryAsync.mockReturnValue(new Promise((resolve) => { close = resolve; }));
      await press();
      await press();
      expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledTimes(1);
      await act(async () => { close({ canceled: true }); });
      await press();
      expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledTimes(2);
      expect(sheet().visible).toBe(false);
    });

    it('offers another picture or none when there is one', async () => {
      ImagePicker.launchImageLibraryAsync.mockClear();
      const { press, sheet } = await open(true);
      await press();
      expect(sheet().visible).toBe(true);
      expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
      mockUpdateUser.mockClear();
      await act(async () => { sheet().actions[1].onPress(); });
      expect(mockUpdateUser).toHaveBeenCalledWith({ profilePicture: null });
    });
  });
});
