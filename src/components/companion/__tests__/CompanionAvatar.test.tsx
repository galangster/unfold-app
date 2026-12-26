import { act, render } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { useCompanionLook } from '@/lib/companion-look';
import { CompanionAvatar } from '../CompanionAvatar';

const mockSetActive = jest.fn();
let mockOnFrame: (frame: object) => void = () => undefined;
let mockReduced = false;
let mockSaving = false;
jest.mock('react-native-reanimated', () => ({
  useSharedValue: (value: unknown) => jest.requireActual('react').useRef({ value }).current,
  useFrameCallback: (callback: (frame: object) => void) => { mockOnFrame = callback; return jest.requireActual('react').useRef({ setActive: mockSetActive }).current; },
}));
jest.mock('@shopify/react-native-skia', () => ({
  Canvas: 'Canvas', Fill: 'Fill', Shader: 'Shader', ImageShader: 'ImageShader', FilterMode: {}, MipmapMode: {},
  Skia: { Color: () => [0, 0, 0, 1], RuntimeEffect: { Make: () => ({}) } },
}));
let mockShapes: { shapes: object | null; isLate: boolean } = { shapes: {}, isLate: false };
jest.mock('../useShapesPicture', () => ({ useShapesPicture: () => mockShapes, noShapes: () => ({}) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true }) }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced }) }));
jest.mock('@/hooks/useLowPowerMode', () => ({ useLowPowerMode: () => mockSaving }));

beforeEach(() => { mockSetActive.mockClear(); mockReduced = false; mockSaving = false; mockShapes = { shapes: {}, isLate: false }; });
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
    listen.mockClear();
  });
});

type Drawn = { type?: string; props?: { uniforms?: { value: { u_form: number[] } } }; children?: Drawn[] | null };
const find = (node: Drawn | Drawn[] | null): Drawn | undefined => (Array.isArray(node) ? node : node ? [node] : [])
  .map((part) => (part.type === 'Shader' ? part : find((part.children ?? []).filter((child) => typeof child === 'object')))).find(Boolean);
const formOf = (screen: Awaited<ReturnType<typeof render>>) => find(screen.toJSON() as Drawn)?.props?.uniforms?.value.u_form[1];
const shown = (screen: Awaited<ReturnType<typeof render>>) => find(screen.toJSON() as Drawn)?.props?.uniforms?.value;

describe('when it may move again', () => {
  const live = (frames: number) => { for (let frame = 0; frame < frames; frame += 1) mockOnFrame({ timeSincePreviousFrame: 34 }); };

  it('goes on from the pose it stood in, not from what it did before', async () => {
    const screen = await render(<CompanionAvatar size={120} form="flame" thinking />);
    live(60);
    expect(formOf(screen)).toBe(0);
    mockReduced = true;
    await screen.rerender(<CompanionAvatar size={120} form="star" />);
    expect(formOf(screen)).toBe(3);
    mockReduced = false;
    await screen.rerender(<CompanionAvatar size={120} form="star" responds={false} />);
    live(1);
    expect(shown(screen)?.u_form).toEqual([3, 3, 1]);
  });
});

describe('before the picture of its shapes is there', () => {
  it('waits a moment for its own shape, and is a pearl if that takes long', async () => {
    mockShapes = { shapes: null, isLate: false };
    const screen = await render(<CompanionAvatar size={64} form="star" animated={false} />);
    expect(formOf(screen)).toBeUndefined();
    mockShapes = { shapes: null, isLate: true };
    await screen.rerender(<CompanionAvatar size={65} form="star" animated={false} />);
    expect(formOf(screen)).toBe(0);
    mockShapes = { shapes: {}, isLate: true };
    await screen.rerender(<CompanionAvatar size={66} form="star" animated={false} />);
    expect(formOf(screen)).toBe(3);
  });

  it('waits for the shape its reader chose too', async () => {
    await act(async () => useCompanionLook.setState({ shape: 'star' }));
    mockShapes = { shapes: null, isLate: false };
    const screen = await render(<CompanionAvatar size={64} animated={false} />);
    expect(formOf(screen)).toBeUndefined();
    mockShapes = { shapes: {}, isLate: false };
    await screen.rerender(<CompanionAvatar size={65} animated={false} />);
    expect(formOf(screen)).toBe(3);
    await act(async () => useCompanionLook.setState({ shape: 'pearl' }));
  });

  it('stays when it was there as a pearl', async () => {
    mockShapes = { shapes: null, isLate: false };
    const screen = await render(<CompanionAvatar size={64} animated={false} />);
    await screen.rerender(<CompanionAvatar size={64} form="star" animated={false} />);
    expect(formOf(screen)).toBe(0);
  });

  it('stays once it came as a pearl after it had waited', async () => {
    mockShapes = { shapes: null, isLate: false };
    const screen = await render(<CompanionAvatar size={64} form="moon" animated={false} />);
    expect(formOf(screen)).toBeUndefined();
    await screen.rerender(<CompanionAvatar size={64} animated={false} />);
    await screen.rerender(<CompanionAvatar size={64} form="moon" animated={false} />);
    expect(formOf(screen)).toBe(0);
  });

  it('is there at once as a pearl', async () => {
    mockShapes = { shapes: null, isLate: false };
    expect(formOf(await render(<CompanionAvatar size={64} animated={false} />))).toBe(0);
  });
});
