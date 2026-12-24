import { act, render } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { CompanionAvatar } from '../CompanionAvatar';

const mockSetActive = jest.fn();
let mockReduced = false;
let mockSaving = false;
jest.mock('react-native-reanimated', () => ({
  useSharedValue: (value: unknown) => jest.requireActual('react').useRef({ value }).current,
  useFrameCallback: () => jest.requireActual('react').useRef({ setActive: mockSetActive }).current,
}));
jest.mock('@shopify/react-native-skia', () => ({ Canvas: () => null, Picture: () => null, Skia: {} }));
jest.mock('../companion-paint', () => ({ createCompanionPaintKit: () => ({}), paintCompanion: jest.fn() }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced }) }));
jest.mock('@/hooks/useLowPowerMode', () => ({ useLowPowerMode: () => mockSaving }));

beforeAll(() => {
  const { Skia } = jest.requireMock('@shopify/react-native-skia');
  Skia.XYWHRect = () => ({});
  Skia.PictureRecorder = () => ({ beginRecording: () => ({ translate: () => {}, scale: () => {} }), finishRecordingAsPicture: () => ({ dispose: () => {} }) });
});
beforeEach(() => { mockSetActive.mockClear(); mockReduced = false; mockSaving = false; });
const isMoving = () => mockSetActive.mock.calls.at(-1)?.[0];

describe('when the companion moves', () => {
  it('moves on a screen in front, and stops when it is not or when it leaves', async () => {
    const screen = await render(<CompanionAvatar size={64} />);
    expect(isMoving()).toBe(true);
    await screen.rerender(<CompanionAvatar size={64} active={false} />);
    expect(isMoving()).toBe(false);
    await screen.rerender(<CompanionAvatar size={64} />);
    expect(isMoving()).toBe(true);
    await screen.unmount();
    expect(isMoving()).toBe(false);
  });

  it('holds still with Reduce Motion and while the phone saves power', async () => {
    mockReduced = true;
    await (await render(<CompanionAvatar size={64} />)).unmount();
    mockReduced = false;
    mockSaving = true;
    await (await render(<CompanionAvatar size={64} />)).unmount();
    expect(mockSetActive).not.toHaveBeenCalledWith(true);
  });

  it('stops in the background', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    await render(<CompanionAvatar size={64} />);
    await act(async () => { listen.mock.calls.forEach(([, listener]) => (listener as (state: string) => void)('background')); });
    expect(isMoving()).toBe(false);
    listen.mockRestore();
  });
});
