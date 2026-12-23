import React from 'react';
import { Alert, Share, Linking } from 'react-native';
import { SupportSection } from '../SupportSection';
import { exportBugReportBundleToFile } from '@/lib/bug-logger';
import { getAuthHeaders } from '@/lib/api-config';
import { authenticatedFetch } from '@/lib/device-credential';
import { pressableAncestor } from '@/lib/__tests__/fixtures/pressable-ancestor';

const renderer = jest.requireActual('react-test-renderer');
const { act } = renderer;

const mockSupport = {
  id: 'anon_11111111-1111-4111-8111-111111111111' as string | null,
  // expo-clipboard resolves true when the clipboard took the text.
  copy: jest.fn(async (_value: string) => true),
};

jest.mock('@/components/AppFeedbackSheet', () => ({ AppFeedbackSheet: () => null }));
jest.mock('react-native-gesture-handler', () => {
  const { TouchableOpacity } = jest.requireActual('react-native');
  return { TouchableOpacity };
});

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  const transition = { duration: () => transition, easing: () => transition };
  const curve = () => undefined;
  return {
    __esModule: true,
    default: { View },
    Easing: { bezier: () => (value: number) => value, cubic: undefined, in: curve, inOut: curve, out: curve },
    FadeIn: transition,
    FadeOut: transition,
    useReducedMotion: () => true,
  };
});

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Error: 'error' },
}));

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => false),
  shareAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-clipboard', () => ({
  setStringAsync: (value: string) => mockSupport.copy(value),
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { android: { package: 'com.unfold.app' } } },
}));

jest.mock('@/components/icons', () =>
  new Proxy({}, { get: (_target, prop) => (typeof prop === 'string' ? prop : undefined) }),
);

jest.mock('@/lib/push-notification-helpers', () => ({
  LEGAL_LINKS: { privacy: 'https://unfoldapp.co/privacy', terms: 'https://unfoldapp.co/terms' },
}));

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    colors: {
      text: '#F5F0EB',
      textMuted: 'rgba(245,240,235,0.6)',
      buttonBackground: 'rgba(245,240,235,0.08)',
      border: 'rgba(245,240,235,0.08)',
    },
  }),
}));

jest.mock('@/hooks/usePremiumAccessPolicy', () => ({
  usePremiumAccessPolicy: () => 'denied',
}));

jest.mock('@/lib/bug-logger', () => ({
  exportBugReportBundleToFile: jest.fn(),
  logBugEvent: jest.fn(),
}));

jest.mock('@/lib/network-error-handler', () => ({
  analyzeNetworkError: () => ({ type: 'unknown', userFriendlyMessage: '' }),
}));

jest.mock('@/lib/api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://api.example.test',
  getAuthHeaders: jest.fn(),
}));

jest.mock('@/lib/device-credential');

// The client fires this one event whenever the identity behind the Support ID changes.
const mockIdentityStateListeners = new Set<() => void>();
function mockSubscribeIdentityState(listener: () => void) {
  mockIdentityStateListeners.add(listener);
  return () => {
    mockIdentityStateListeners.delete(listener);
  };
}
function mockIdentityStateChanged(id: string | null) {
  mockSupport.id = id;
  act(() => {
    mockIdentityStateListeners.forEach((listener) => listener());
  });
}

jest.mock('@/lib/revenuecatClient', () => ({
  getRevenueCatSupportId: () => mockSupport.id,
  subscribeRevenueCatIdentityState: mockSubscribeIdentityState,
}));

jest.mock('../SettingsSectionHeader', () => ({
  SettingsSectionHeader: () => null,
  getSettingsCardStyle: () => ({}),
}));

const mountedSections: { unmount: () => void }[] = [];

function createSection() {
  let tree: { root: any; unmount: () => void };
  act(() => {
    tree = renderer.create(<SupportSection />);
  });
  mountedSections.push(tree!);
  return tree!;
}

function sectionText(node: any): string {
  return node.children
    .map((child: any) => (typeof child === 'string' ? child : sectionText(child)))
    .join(' ');
}

afterEach(() => {
  // Unmounting ends the Copied confirmation and its timer.
  act(() => {
    mountedSections.splice(0).forEach((tree) => tree.unmount());
  });
});

describe('SupportSection Support ID', () => {
  let alertSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    mockSupport.id = 'anon_11111111-1111-4111-8111-111111111111';
    mockSupport.copy.mockResolvedValue(true);
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  });

  afterEach(() => {
    alertSpy.mockRestore();
  });

  it('copies the exact trusted ID only after an explicit accessible tap', async () => {
    const tree = createSection();
    const row = tree.root.findAll((node: { props: Record<string, unknown> }) => node.props.accessibilityLabel === 'Copy Support ID' && node.props.accessibilityRole === 'button')[0];

    expect(row.props.accessibilityRole).toBe('button');
    expect(row.props.accessibilityHint).toBe('Copies the identifier used to find your subscription account.');
    expect(mockSupport.copy).not.toHaveBeenCalled();

    await act(async () => {
      await row.props.onPress();
    });

    expect(mockSupport.copy).toHaveBeenCalledWith('anon_11111111-1111-4111-8111-111111111111');
    expect(alertSpy).not.toHaveBeenCalled();
    expect(tree.root.findAllByProps({ testID: 'support-id-copied-toast' }).length).toBeGreaterThan(0);
    expect(sectionText(tree.root.findByProps({ testID: 'support-id-row' }))).toContain('Copied');
  });

  it('shows a shortened Support ID inline and keeps the full ID for the clipboard', () => {
    const tree = createSection();
    const rowText = sectionText(tree.root.findByProps({ testID: 'support-id-row' }));

    expect(rowText).toContain('Support ID');
    expect(rowText).toContain('anon_11111…111111');
    expect(rowText).not.toContain('anon_11111111-1111-4111-8111-111111111111');
    expect(tree.root.findAllByProps({ testID: 'support-id-copied-toast' })).toHaveLength(0);
  });

  it('shows the Support ID when the account verifies after Settings opens', () => {
    mockSupport.id = null;
    const tree = createSection();
    expect(sectionText(tree.root.findByProps({ testID: 'support-id-row' }))).toContain('For account help');

    mockIdentityStateChanged('anon_22222222-2222-4222-8222-222222222222');

    expect(sectionText(tree.root.findByProps({ testID: 'support-id-row' }))).toContain('anon_22222…222222');
  });

  it('drops a shown Support ID when the account check later fails', () => {
    const tree = createSection();
    expect(sectionText(tree.root.findByProps({ testID: 'support-id-row' }))).toContain('anon_11111…111111');

    mockIdentityStateChanged(null);

    const rowText = sectionText(tree.root.findByProps({ testID: 'support-id-row' }));
    expect(rowText).toContain('For account help');
    expect(rowText).not.toContain('anon_11111…111111');
  });

  it('explains when a trusted Support ID is unavailable without touching the clipboard', async () => {
    mockSupport.id = null;
    const tree = createSection();

    await act(async () => {
      await tree.root.findByProps({ accessibilityLabel: 'Copy Support ID' }).props.onPress();
    });

    expect(mockSupport.copy).not.toHaveBeenCalled();
    expect(alertSpy).toHaveBeenCalledWith(
      'Support ID unavailable',
      'Unlock your device, restart Unfold, and try again.',
    );
  });

  it('reports clipboard failure without claiming the ID was copied', async () => {
    mockSupport.copy.mockRejectedValueOnce(new Error('clipboard unavailable'));
    const tree = createSection();

    await act(async () => {
      await tree.root.findByProps({ accessibilityLabel: 'Copy Support ID' }).props.onPress();
    });

    expect(alertSpy).toHaveBeenCalledWith("Couldn't copy Support ID", 'Please try again.');
    expect(tree.root.findAllByProps({ testID: 'support-id-copied-toast' })).toHaveLength(0);
  });
});

describe('SupportSection bug report request', () => {
  const spies: jest.SpyInstance[] = [];

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    spies.splice(0).forEach((spy) => spy.mockRestore());
  });

  function sendWithoutNote() {
    const cancelPrompt: typeof Alert.prompt = (_title, _message, callbackOrButtons) => {
      if (Array.isArray(callbackOrButtons)) {
        callbackOrButtons.find((button) => button.text === 'Send')?.onPress?.();
      }
    };
    spies.push(
      jest.spyOn(Alert, 'prompt').mockImplementation(cancelPrompt),
      jest.spyOn(Alert, 'alert').mockImplementation((title, _message, buttons) => {
        if (title === 'Report a bug?' && Array.isArray(buttons)) {
          buttons.find((button) => button.text === 'Continue')?.onPress?.();
        }
      }),
    );
  }

  it('does not create or send diagnostics when the note prompt is cancelled', async () => {
    spies.push(
      jest.spyOn(Alert, 'prompt').mockImplementation((_title, _message, buttons) => {
        if (Array.isArray(buttons)) {
          buttons.find((button) => button.style === 'cancel')?.onPress?.();
        }
      }),
    );

    const tree = createSection();
    const row = pressableAncestor(tree.root.findByProps({ children: 'Report a bug' }));
    await act(async () => {
      await row.props.onPress();
    });

    expect(exportBugReportBundleToFile).not.toHaveBeenCalled();
    expect(authenticatedFetch).not.toHaveBeenCalled();
  });

  it('sends the bug-report email through authenticatedFetch with an abort signal', async () => {
    (getAuthHeaders as jest.Mock).mockResolvedValue({ 'Content-Type': 'application/json' });
    (exportBugReportBundleToFile as jest.Mock).mockResolvedValue({
      path: '/tmp/bug.json',
      bundle: { events: [] },
      triageSummary: { headline: 'ok' },
    });
    global.fetch = jest.fn().mockResolvedValue({ ok: true }) as unknown as typeof fetch;
    sendWithoutNote();

    const tree = createSection();
    const row = pressableAncestor(tree.root.findByProps({ children: 'Report a bug' }));
    await act(async () => {
      await row.props.onPress();
    });

    expect(authenticatedFetch).toHaveBeenCalledWith(
      'https://api.example.test/api/bug-report/email',
      expect.objectContaining({
        method: 'POST',
        signal: expect.any(AbortSignal),
      }),
    );
  });
});


describe('SupportSection sharing and rating', () => {
  it('offers sharing without adding personal content', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.dismissedAction });
    const tree = createSection();
    await act(async () => tree.root.findByProps({ accessibilityLabel: 'Share Unfold' }).props.onPress());
    expect(share).toHaveBeenCalledWith({ title: 'Unfold', message: 'A little space for Scripture, every day. Try Unfold: https://unfoldapp.co' });
    act(() => tree.unmount());
    share.mockRestore();
  });
  it('keeps a manual App Store review link available', async () => {
    const link = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const tree = createSection();
    await act(async () => tree.root.findByProps({ accessibilityLabel: 'Rate Unfold' }).props.onPress());
    expect(link).toHaveBeenCalledWith('https://apps.apple.com/app/id6760814444?action=write-review');
    act(() => tree.unmount());
    link.mockRestore();
  });
});
