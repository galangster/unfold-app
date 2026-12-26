import React from 'react';

const renderer = require('react-test-renderer');
const { act } = renderer;
const { TouchableOpacity } = require('react-native');

const mockSpeechHandlers: Record<string, Array<(event?: any) => void>> = {};
const mockStart = jest.fn();
const mockStop = jest.fn();
let mockReducedMotion = true;
const mockCancelAnimation = jest.fn();
const mockWithRepeat = jest.fn((animation: unknown) => animation);
const mockRequestPermissionsAsync = jest.fn(async () => ({ granted: true }));
const mockRecognitionLease = {
  configure: jest.fn(async () => true),
  isActive: jest.fn(() => true),
  release: jest.fn(),
};
const mockAcquireSpeechRecognitionSession = jest.fn(() => mockRecognitionLease);

jest.mock('@/lib/voice-audio-session', () => ({
  acquireSpeechRecognitionSession: () => mockAcquireSpeechRecognitionSession(),
}));

jest.mock('expo-speech-recognition', () => ({
  ExpoSpeechRecognitionModule: {
    requestPermissionsAsync: mockRequestPermissionsAsync,
    start: mockStart,
    stop: mockStop,
  },
  useSpeechRecognitionEvent: (eventName: string, handler: (event?: any) => void) => {
    const React = require('react');

    React.useEffect(() => {
      mockSpeechHandlers[eventName] = mockSpeechHandlers[eventName] || [];
      mockSpeechHandlers[eventName].push(handler);

      return () => {
        const handlers = mockSpeechHandlers[eventName];
        if (!handlers) return;
        const index = handlers.indexOf(handler);
        if (index !== -1) handlers.splice(index, 1);
      };
    }, [eventName, handler]);
  },
}));

const mockHoldMusic = jest.fn();
const mockLetMusicBack = jest.fn();
jest.mock('@/lib/ambient-audio-coordination', () => ({
  beginAmbientVoiceInterruption: () => mockHoldMusic(),
  endAmbientVoiceInterruption: () => mockLetMusicBack(),
}));

jest.mock('@/hooks/useAccessibility', () => ({
  useAccessibleAnimation: () => ({ reducedMotion: mockReducedMotion }),
}));

jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(),
  impactAsync: jest.fn(),
  NotificationFeedbackType: {
    Error: 'error',
    Success: 'success',
    Warning: 'warning',
  },
  ImpactFeedbackStyle: {
    Light: 'light',
    Medium: 'medium',
  },
}));

jest.mock('phosphor-react-native', () => ({
  CheckIcon: () => null,
  MicrophoneIcon: () => null,
  XIcon: () => null,
}));

jest.mock('@/components/ui', () => ({
  alpha: (color: string) => color,
}));

jest.mock('@/lib/theme', () => ({
  useTheme: () => ({
    colors: {
      accent: '#D4AF37',
      background: '#000000',
      buttonBackground: '#222222',
      inputBackground: '#111111',
      textMuted: '#999999',
      textSubtle: '#777777',
    },
  }),
}));

jest.mock('react-native-reanimated', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = require('react-native');

  return {
    __esModule: true,
    default: {
      View,
    },
    FadeIn: { duration: () => ({ easing: () => ({}) }) },
    FadeOut: { duration: () => ({ easing: () => ({}) }) },
    Easing: { bezier: () => (value: number) => value,
      cubic: 'cubic',
      in: () => 'in',
      inOut: () => 'inOut',
      out: () => 'out',
      sin: 'sin',
    },
    useAnimatedStyle: (factory: () => unknown) => factory(),
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => React.useRef({ value }).current,
    cancelAnimation: mockCancelAnimation,
    withDelay: (_delay: number, animation: unknown) => animation,
    withRepeat: mockWithRepeat,
    withSequence: (...animations: unknown[]) => animations[animations.length - 1],
    withTiming: (value: unknown) => value,
  };
});

const { endDictation, VoiceInputBar, voiceLevelFromVolume } = require('../VoiceInputBar');

function barScales(tree: any): number[] {
  const { StyleSheet, View } = require('react-native');
  return tree.root
    .findAll((node: any) => node.type === View)
    .map((node: any) => StyleSheet.flatten(node.props.style)?.transform?.[0]?.scaleY)
    .filter((scale: unknown) => typeof scale === 'number');
}

function dispatchSpeechEvent(eventName: string, event?: any) {
  [...(mockSpeechHandlers[eventName] ?? [])].forEach((handler) => handler(event));
}

function findPressablesByLabel(root: any, accessibilityLabel: string) {
  return root
    .findAll((node: any) => node.type === TouchableOpacity && node.props.accessibilityLabel === accessibilityLabel)
    .filter((node: any) => typeof node.props.onPress === 'function');
}

describe('VoiceInputBar', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    Object.keys(mockSpeechHandlers).forEach((key) => { delete mockSpeechHandlers[key]; });
    mockStart.mockClear();
    mockStop.mockClear();
    mockReducedMotion = true;
    mockCancelAnimation.mockClear();
    mockWithRepeat.mockClear();
    mockRequestPermissionsAsync.mockClear();
    mockRequestPermissionsAsync.mockResolvedValue({ granted: true });
    mockRecognitionLease.configure.mockReset();
    mockRecognitionLease.configure.mockResolvedValue(true);
    mockRecognitionLease.isActive.mockReset();
    mockRecognitionLease.isActive.mockReturnValue(true);
    mockRecognitionLease.release.mockClear();
    mockAcquireSpeechRecognitionSession.mockClear();
    mockAcquireSpeechRecognitionSession.mockReturnValue(mockRecognitionLease);
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  it('names the button in words when asked, and still starts recording', async () => {
    let tree: any;
    await act(async () => {
      tree = renderer.create(<VoiceInputBar named value="" onChangeText={jest.fn()} />);
    });
    expect(findPressablesByLabel(tree.root, 'Tap to speak')).toHaveLength(0);
    await act(async () => {
      await findPressablesByLabel(tree.root, 'Speak')[0].props.onPress();
    });
    expect(mockStart).toHaveBeenCalled();
    await act(async () => tree.unmount());
  });

  it('keeps recording static when Reduce Motion is enabled', async () => {
    let tree: any;
    await act(async () => {
      tree = renderer.create(<VoiceInputBar value="" onChangeText={jest.fn()} />);
    });
    await act(async () => {
      await findPressablesByLabel(tree.root, 'Tap to speak')[0].props.onPress();
    });
    expect(mockStart).toHaveBeenCalled();
    expect(mockWithRepeat).not.toHaveBeenCalled();
    await act(async () => tree.unmount());
  });

  it('says why nothing happens when the microphone is off, and offers Settings', async () => {
    const { Alert, Linking } = jest.requireActual<typeof import('react-native')>('react-native');
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    mockRequestPermissionsAsync.mockResolvedValueOnce({ granted: false });

    let tree: any;
    await act(async () => {
      tree = renderer.create(<VoiceInputBar value="" onChangeText={jest.fn()} />);
    });
    await act(async () => {
      await findPressablesByLabel(tree.root, 'Tap to speak')[0].props.onPress();
    });

    expect(mockStart).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledTimes(1);
    alert.mock.calls[0][2]?.find((button) => button.text === 'Open Settings')?.onPress?.();
    expect(openSettings).toHaveBeenCalledTimes(1);
    await act(async () => tree.unmount());
    alert.mockRestore();
    openSettings.mockRestore();
  });

  it('keeps listening through a live motion preference change', async () => {
    mockReducedMotion = false;
    const onChangeText = jest.fn();
    let tree: any;
    await act(async () => {
      tree = renderer.create(<VoiceInputBar value="" onChangeText={onChangeText} autoStart />);
    });
    const starts = mockStart.mock.calls.length;
    mockReducedMotion = true;
    await act(async () => {
      tree.update(<VoiceInputBar value="" onChangeText={onChangeText} autoStart />);
    });
    expect(barScales(tree)).toEqual([0.38, 0.72, 1, 0.55, 0.88]);
    expect(mockStart).toHaveBeenCalledTimes(starts);
    expect(mockStop).not.toHaveBeenCalled();
    await act(async () => tree.unmount());
  });

  it('rests in silence and rises with the voice', async () => {
    mockReducedMotion = false;
    let tree: any;
    await act(async () => {
      tree = renderer.create(<VoiceInputBar value="" onChangeText={jest.fn()} autoStart />);
    });
    expect(mockStart).toHaveBeenCalledWith(expect.objectContaining({
      volumeChangeEventOptions: { enabled: true, intervalMillis: 100 },
    }));
    const rest = barScales(tree);
    expect(new Set(rest).size).toBe(1);
    expect(mockWithRepeat).not.toHaveBeenCalled();

    await act(async () => {
      dispatchSpeechEvent('volumechange', { value: 7 });
      dispatchSpeechEvent('result', { isFinal: false, results: [{ transcript: 'Lord' }] });
    });
    const loud = barScales(tree);
    expect(loud[2]).toBeCloseTo(1);
    loud.forEach((scale: number, i: number) => expect(scale).toBeGreaterThan(rest[i]));
    await act(async () => tree.unmount());
  });

  it('shows what is already written before the new words, when asked to', async () => {
    let tree: any;
    await act(async () => {
      tree = renderer.create(<VoiceInputBar value="Dear God," onChangeText={jest.fn()} autoStart showsValue />);
    });
    act(() => dispatchSpeechEvent('result', { isFinal: false, results: [{ transcript: 'thank you' }] }));
    const shown = JSON.stringify(tree.toJSON());
    expect(shown.indexOf('Dear God, ')).toBeGreaterThan(-1);
    expect(shown.indexOf('thank you')).toBeGreaterThan(shown.indexOf('Dear God, '));
    await act(async () => tree.unmount());
  });

  it('shows the words as they are heard, across pauses', async () => {
    let tree: any;
    await act(async () => {
      tree = renderer.create(<VoiceInputBar value="" onChangeText={jest.fn()} autoStart />);
    });
    const line = () => tree.root.findAllByProps({ testID: 'voice-heard' })[0].props.children[1];
    expect(line()).toBe('Listening…');
    act(() => dispatchSpeechEvent('result', { isFinal: true, results: [{ transcript: 'I am tired.' }] }));
    expect(line()).toBe('I am tired.');
    act(() => dispatchSpeechEvent('result', { isFinal: false, results: [{ transcript: 'Really' }] }));
    expect(line()).toBe('I am tired. Really');
    await act(async () => tree.unmount());
  });

  it.each([[-2, 0], [1, 0], [4, 0.5], [7, 1], [10, 1], [NaN, 0]])('maps volume %p to level %p', (volume, level) => {
    expect(voiceLevelFromVolume(volume)).toBeCloseTo(level);
  });

  it('does not start recognition when the bar unmounts during the permission prompt (Greptile A11)', async () => {
    let grant: (value: { granted: boolean }) => void = () => undefined;
    mockRequestPermissionsAsync.mockImplementation(() => new Promise<{ granted: boolean }>((resolve) => { grant = resolve; }));

    let tree: any;
    await act(async () => {
      tree = renderer.create(<VoiceInputBar value="" onChangeText={jest.fn()} />);
    });
    await act(async () => {
      void findPressablesByLabel(tree.root, 'Tap to speak')[0].props.onPress();
    });
    expect(mockRequestPermissionsAsync).toHaveBeenCalledTimes(1);

    await act(async () => {
      tree.unmount();
    });
    await act(async () => {
      grant({ granted: true });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockStart).not.toHaveBeenCalled();
  });

  it.each([[true, ['Dear God, thank you']], [undefined, []]])('keeps what it heard when its field goes away only when asked to (%p)', async (keepsHeard, kept) => {
    const onChangeText = jest.fn();
    let tree: any;
    await act(async () => {
      tree = renderer.create(<VoiceInputBar value="Dear God," onChangeText={onChangeText} autoStart keepsHeard={keepsHeard} />);
    });
    act(() => dispatchSpeechEvent('result', { isFinal: false, results: [{ transcript: 'thank you' }] }));
    await act(async () => tree.unmount());
    expect(onChangeText.mock.calls.flat()).toEqual(kept);
  });

  it('waits for the serialized mode barrier and cancels an obsolete start', async () => {
    let releaseBarrier!: (ready: boolean) => void;
    mockRecognitionLease.configure.mockImplementationOnce(
      () => new Promise<boolean>((resolve) => { releaseBarrier = resolve; }),
    );
    let tree: any;
    await act(async () => {
      tree = renderer.create(<VoiceInputBar value="" onChangeText={jest.fn()} />);
    });
    await act(async () => {
      void tree.root.findByProps({ accessibilityLabel: 'Tap to speak' }).props.onPress();
      await Promise.resolve();
    });
    expect(mockStart).not.toHaveBeenCalled();

    await act(async () => {
      tree.unmount();
    });
    await act(async () => {
      releaseBarrier(true);
      await Promise.resolve();
    });
    expect(mockStart).not.toHaveBeenCalled();
    expect(mockRecognitionLease.release).toHaveBeenCalledTimes(1);
  });

  it('ends for a page that is about to be covered: what was heard is kept, and one about to listen never does', async () => {
    const onChangeText = jest.fn();
    let tree: any;
    await act(async () => { tree = renderer.create(<VoiceInputBar value="" onChangeText={onChangeText} />); });
    const speak = () => act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Tap to speak' }).props.onPress();
      await Promise.resolve();
    });
    await speak();
    act(() => dispatchSpeechEvent('result', { isFinal: false, results: [{ transcript: 'Half a sentence' }] }));
    act(() => endDictation());
    expect(onChangeText).toHaveBeenCalledWith('Half a sentence');
    expect(mockStop).toHaveBeenCalled();

    let ready!: (is: boolean) => void;
    mockRecognitionLease.configure.mockImplementationOnce(() => new Promise<boolean>((resolve) => { ready = resolve; }));
    mockStart.mockClear();
    await speak();
    act(() => endDictation());
    await act(async () => {
      ready(true);
      await Promise.resolve();
    });
    expect(mockStart).not.toHaveBeenCalled();
    tree.root.findByProps({ accessibilityLabel: 'Tap to speak' });
  });

  it('keeps finalized speech from before a silence restart when accepting dictation', async () => {
    const onChangeText = jest.fn();
    let tree: any;

    await act(async () => {
      tree = renderer.create(<VoiceInputBar value="" onChangeText={onChangeText} />);
    });

    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Tap to speak' }).props.onPress();
      await Promise.resolve();
    });

    act(() => {
      dispatchSpeechEvent('result', {
        isFinal: true,
        results: [{ transcript: 'Sentence one.' }],
      });
    });

    await act(async () => {
      dispatchSpeechEvent('end');
      await Promise.resolve();
    });

    expect(mockStart).toHaveBeenCalledTimes(2);

    act(() => {
      dispatchSpeechEvent('result', {
        isFinal: true,
        results: [{ transcript: 'Sentence two.' }],
      });
    });

    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Accept voice input' }).props.onPress();
      jest.advanceTimersByTime(250);
    });

    expect(onChangeText).toHaveBeenCalledWith('Sentence one. Sentence two.');
  });

  it('waits for a pending final result before accepting dictation', async () => {
    const onChangeText = jest.fn();
    let tree: any;

    await act(async () => {
      tree = renderer.create(<VoiceInputBar value="" onChangeText={onChangeText} />);
    });

    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Tap to speak' }).props.onPress();
      await Promise.resolve();
    });

    act(() => {
      dispatchSpeechEvent('result', {
        isFinal: false,
        results: [{ transcript: 'Sentence one' }],
      });
    });

    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Accept voice input' }).props.onPress();
    });

    act(() => {
      dispatchSpeechEvent('result', {
        isFinal: true,
        results: [{ transcript: 'Sentence one trailing words.' }],
      });
    });

    act(() => {
      jest.advanceTimersByTime(250);
    });

    expect(onChangeText).toHaveBeenCalledWith('Sentence one trailing words.');
  });

  // A journal field can unmount its voice bar inside the flush, for example on a
  // switch from Free write to SOAP. The words the reader accepted still arrive.
  it('commits an accepted transcript when the bar unmounts before the flush ends', async () => {
    const onChangeText = jest.fn();
    let tree: any;

    await act(async () => {
      tree = renderer.create(<VoiceInputBar value="" onChangeText={onChangeText} />);
    });

    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Tap to speak' }).props.onPress();
      await Promise.resolve();
    });

    act(() => {
      dispatchSpeechEvent('result', {
        isFinal: true,
        results: [{ transcript: 'Words for the journal.' }],
      });
    });

    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Accept voice input' }).props.onPress();
    });
    act(() => tree.unmount());
    act(() => {
      jest.advanceTimersByTime(250);
    });

    expect(onChangeText).toHaveBeenCalledWith('Words for the journal.');
  });

  it('routes speech only to the most recently started voice input', async () => {
    const onChangeTextA = jest.fn();
    const onChangeTextB = jest.fn();
    let tree: any;

    try {
      await act(async () => {
        tree = renderer.create(
          <>
            <VoiceInputBar value="" onChangeText={onChangeTextA} />
            <VoiceInputBar value="" onChangeText={onChangeTextB} />
          </>,
        );
      });

      await act(async () => {
        await findPressablesByLabel(tree.root, 'Tap to speak')[0].props.onPress();
      });

      act(() => {
        dispatchSpeechEvent('result', {
          isFinal: false,
          results: [{ transcript: 'First field words' }],
        });
      });

      await act(async () => {
        await findPressablesByLabel(tree.root, 'Tap to speak')[0].props.onPress();
      });

      // Handoff commits the first field's in-progress dictation to its own
      // field — spoken words never silently vanish on takeover.
      expect(onChangeTextA).toHaveBeenCalledWith('First field words');

      expect(mockStop).toHaveBeenCalledTimes(1);
      expect(findPressablesByLabel(tree.root, 'Accept voice input')).toHaveLength(1);

      act(() => {
        dispatchSpeechEvent('result', {
          isFinal: true,
          results: [{ transcript: 'Second field only.' }],
        });
      });

      act(() => {
        findPressablesByLabel(tree.root, 'Accept voice input')[0].props.onPress();
        jest.advanceTimersByTime(250);
      });

      expect(onChangeTextB).toHaveBeenCalledWith('Second field only.');

      const remainingAcceptButtons = findPressablesByLabel(tree.root, 'Accept voice input');
      if (remainingAcceptButtons.length > 0) {
        act(() => {
          remainingAcceptButtons[0].props.onPress();
          jest.advanceTimersByTime(250);
        });
      }

      expect(onChangeTextA).toHaveBeenCalledTimes(1);
    } finally {
      if (tree) {
        act(() => {
          tree.unmount();
        });
      }
    }
  });

  it('restarts the shared recognizer at most once when a transferred session ends', async () => {
    const onChangeTextA = jest.fn();
    const onChangeTextB = jest.fn();
    let tree: any;

    try {
      await act(async () => {
        tree = renderer.create(
          <>
            <VoiceInputBar value="" onChangeText={onChangeTextA} />
            <VoiceInputBar value="" onChangeText={onChangeTextB} />
          </>,
        );
      });

      await act(async () => {
        await findPressablesByLabel(tree.root, 'Tap to speak')[0].props.onPress();
      });

      await act(async () => {
        await findPressablesByLabel(tree.root, 'Tap to speak')[0].props.onPress();
      });

      const startsBeforeEnd = mockStart.mock.calls.length;

      await act(async () => {
        dispatchSpeechEvent('end');
        await Promise.resolve();
      });

      expect(mockStart).toHaveBeenCalledTimes(startsBeforeEnd + 1);
    } finally {
      if (tree) {
        act(() => {
          tree.unmount();
        });
      }
    }
  });

  it('holds music back while it listens and lets it play again after', async () => {
    mockHoldMusic.mockClear();
    mockLetMusicBack.mockClear();
    const onChangeText = jest.fn();
    let tree: any;

    try {
      await act(async () => {
        tree = renderer.create(<VoiceInputBar value="" onChangeText={onChangeText} />);
      });

      await act(async () => {
        await findPressablesByLabel(tree.root, 'Tap to speak')[0].props.onPress();
      });

      expect(mockHoldMusic).toHaveBeenCalled();
      expect(mockLetMusicBack).not.toHaveBeenCalled();

      act(() => {
        dispatchSpeechEvent('result', {
          isFinal: true,
          results: [{ transcript: 'Music test.' }],
        });
      });

      act(() => {
        findPressablesByLabel(tree.root, 'Accept voice input')[0].props.onPress();
        jest.advanceTimersByTime(250);
      });

      expect(onChangeText).toHaveBeenCalledWith('Music test.');
      expect(mockLetMusicBack).toHaveBeenCalled();
    } finally {
      if (tree) {
        act(() => {
          tree.unmount();
        });
      }
    }
  });

  describe('when a recording ends without the reader accepting it', () => {
    async function record(props: Record<string, unknown> = {}) {
      const onChangeText = jest.fn();
      const onEnded = jest.fn();
      let tree: any;
      await act(async () => {
        tree = renderer.create(
          <VoiceInputBar value="" onChangeText={onChangeText} onEnded={onEnded} autoStart {...props} />,
        );
      });
      return { tree, onChangeText, onEnded };
    }

    it('keeps the words already heard when the recognizer fails, and says it stopped', async () => {
      const { tree, onChangeText, onEnded } = await record();
      act(() => dispatchSpeechEvent('result', { isFinal: true, results: [{ transcript: 'I am worried about my dad.' }] }));
      act(() => dispatchSpeechEvent('result', { isFinal: false, results: [{ transcript: 'He is' }] }));
      act(() => dispatchSpeechEvent('error', { error: 'network' }));

      expect(onChangeText).toHaveBeenCalledTimes(1);
      expect(onChangeText).toHaveBeenCalledWith('I am worried about my dad. He is');
      expect(onEnded).toHaveBeenCalledTimes(1);
      expect(onEnded).toHaveBeenCalledWith('stopped');
      await act(async () => tree.unmount());
    });

    it('keeps the words at the longest recording, and says why it stopped', async () => {
      const { tree, onChangeText, onEnded } = await record();
      act(() => dispatchSpeechEvent('result', { isFinal: false, results: [{ transcript: 'Still talking' }] }));
      for (let second = 0; second < 60; second += 1) act(() => { jest.advanceTimersByTime(1000); });
      await act(async () => { jest.advanceTimersByTime(300); });
      expect(onChangeText).toHaveBeenCalledWith('Still talking');
      expect(onEnded).toHaveBeenCalledTimes(1);
      expect(onEnded).toHaveBeenCalledWith('limit');
      await act(async () => tree.unmount());
    });

    it('says so when the recognizer fails before any words', async () => {
      const { tree, onChangeText, onEnded } = await record();
      act(() => dispatchSpeechEvent('error', { error: 'network' }));
      expect(onChangeText).not.toHaveBeenCalled();
      expect(onEnded).toHaveBeenCalledTimes(1);
      expect(onEnded).toHaveBeenCalledWith('failed');
      await act(async () => tree.unmount());
    });

    it('says so when nothing was heard', async () => {
      const { tree, onEnded } = await record();
      act(() => dispatchSpeechEvent('error', { error: 'no-speech' }));
      expect(onEnded).toHaveBeenCalledWith('empty');
      await act(async () => tree.unmount());
    });

    it('says so when the reader accepts silence', async () => {
      const { tree, onChangeText, onEnded } = await record();
      await act(async () => {
        findPressablesByLabel(tree.root, 'Accept voice input')[0].props.onPress();
        jest.advanceTimersByTime(250);
      });
      expect(onChangeText).not.toHaveBeenCalled();
      expect(onEnded).toHaveBeenCalledTimes(1);
      expect(onEnded).toHaveBeenCalledWith('empty');
      await act(async () => tree.unmount());
    });

    it('adds the words once when an error lands while the accepted words settle', async () => {
      const { tree, onChangeText, onEnded } = await record();
      act(() => dispatchSpeechEvent('result', { isFinal: false, results: [{ transcript: 'Thank you' }] }));
      await act(async () => {
        findPressablesByLabel(tree.root, 'Accept voice input')[0].props.onPress();
        dispatchSpeechEvent('error', { error: 'no-speech' });
        jest.advanceTimersByTime(250);
      });
      expect(onChangeText).toHaveBeenCalledTimes(1);
      expect(onChangeText).toHaveBeenCalledWith('Thank you');
      expect(onEnded).not.toHaveBeenCalled();
      await act(async () => tree.unmount());
    });

    it('reports a failure when the microphone cannot be claimed', async () => {
      mockAcquireSpeechRecognitionSession.mockReturnValue(null as never);
      const { tree, onEnded } = await record();
      expect(onEnded).toHaveBeenCalledWith('failed');
      await act(async () => tree.unmount());
    });

    it('reports a failure when the permission request itself fails', async () => {
      mockRequestPermissionsAsync.mockRejectedValueOnce(new Error('unavailable'));
      const { tree, onEnded } = await record();
      expect(mockStart).not.toHaveBeenCalled();
      expect(onEnded).toHaveBeenCalledWith('failed');
      await act(async () => tree.unmount());
    });

    it('stays quiet when the reader cancels', async () => {
      const onCancel = jest.fn();
      const { tree, onChangeText, onEnded } = await record({ onCancel });
      act(() => dispatchSpeechEvent('result', { isFinal: true, results: [{ transcript: 'Never mind.' }] }));
      act(() => findPressablesByLabel(tree.root, 'Cancel voice input')[0].props.onPress());
      expect(onCancel).toHaveBeenCalledTimes(1);
      expect(onChangeText).not.toHaveBeenCalled();
      expect(onEnded).not.toHaveBeenCalled();
      await act(async () => tree.unmount());
    });
  });
});
