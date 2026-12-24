/* eslint-disable @typescript-eslint/no-require-imports, import/first */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';

const renderer = require('react-test-renderer');

jest.mock('react-native-reanimated', () => {
  const { View: RNView } = require('react-native');
  const easingFn = () => 0;
  return {
    __esModule: true,
    default: { View: RNView, createAnimatedComponent: (c: unknown) => c },
    Easing: {
      linear: easingFn,
      ease: easingFn,
      bezier: () => easingFn,
      in: () => easingFn,
      out: () => easingFn,
      inOut: () => easingFn,
    },
    ReduceMotion: { System: 'system', Always: 'always', Never: 'never' },
    interpolate: (value: number) => value,
    cancelAnimation: jest.fn(),
    useSharedValue: (initial: unknown) => {
      const React = require('react');
      const sharedValue = React.useRef(null) as { current: { value: unknown } | null };
      if (sharedValue.current === null) {
        sharedValue.current = { value: initial };
      }
      return sharedValue.current;
    },
    useDerivedValue: (factory: () => unknown) => {
      const React = require('react');
      const factoryRef = React.useRef(factory) as { current: () => unknown };
      factoryRef.current = factory;
      const derivedValue = React.useRef(null) as { current: { readonly value: unknown } | null };
      if (derivedValue.current === null) {
        derivedValue.current = {
          get value() {
            return factoryRef.current();
          },
        };
      }
      return derivedValue.current;
    },
    useAnimatedStyle: (fn: () => unknown) => {
      try {
        return fn();
      } catch {
        return {};
      }
    },
    withTiming: jest.fn((toValue: unknown) => toValue),
    withRepeat: jest.fn((animation: unknown) => animation),
    withDelay: jest.fn((_delay: number, animation: unknown) => animation),
    withSequence: jest.fn((...parts: unknown[]) => parts[0]),
    useReducedMotion: () => false,
  };
});

jest.mock('@/hooks/useAccessibility', () => ({
  useAccessibleAnimation: () => ({ reducedMotion: false }),
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light' },
}));

jest.mock('@/components/companion/CompanionAvatar', () => ({ CompanionAvatar: 'Avatar' }));

import { CompanionOrb } from '../CompanionOrb';

describe('CompanionOrb', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('keeps a stable square frame for rest and thinking', () => {
    let tree: ReturnType<typeof renderer.create>;
    renderer.act(() => {
      tree = renderer.create(
        <CompanionOrb accentColor="#C8A55C" size={32} thinking={false} />,
      );
    });
    expect(tree!.toJSON().props.style).toEqual(
      expect.objectContaining({ width: 32, height: 32 }),
    );

    renderer.act(() => {
      tree.update(<CompanionOrb accentColor="#C8A55C" size={32} thinking />);
    });
    expect(tree!.toJSON().props.style).toEqual(
      expect.objectContaining({ width: 32, height: 32 }),
    );
  });

  it('adds button semantics only when pressable and never labels the orb as AI', () => {
    let decorative: ReturnType<typeof renderer.create>;
    renderer.act(() => {
      decorative = renderer.create(<CompanionOrb accentColor="#C8A55C" size={24} />);
    });
    expect(decorative!.root.findAllByType(TouchableOpacity)).toHaveLength(0);

    const onPress = jest.fn();
    let pressable: ReturnType<typeof renderer.create>;
    renderer.act(() => {
      pressable = renderer.create(
        <CompanionOrb accentColor="#C8A55C" size={32} onPress={onPress} />,
      );
    });
    const button = pressable!.root.findByType(TouchableOpacity);
    expect(button.props.accessibilityRole).toBe('button');
    expect(button.props.accessibilityLabel).toBe('Companion');
    expect(button.props.accessibilityLabel).not.toMatch(/AI/i);
    renderer.act(() => {
      button.props.onPress();
    });
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('keeps the badge on the shared orb without changing the frame', () => {
    let tree: ReturnType<typeof renderer.create>;
    renderer.act(() => {
      tree = renderer.create(
        <CompanionOrb accentColor="#C8A55C" size={36} showBadge isActive />,
      );
    });
    const badges = tree!.root.findAll(
      (node: { type?: unknown; props?: { style?: { backgroundColor?: string; width?: number } } }) =>
        typeof node.type === 'string' && node.props?.style?.backgroundColor === '#C8A55C' && node.props.style.width === 8,
    );
    expect(badges).toHaveLength(1);
    expect(tree!.toJSON().props.style).toEqual(
      expect.objectContaining({ width: 36, height: 36 }),
    );
  });

  it('accepts isActive without treating it as thinking', () => {
    let tree: ReturnType<typeof renderer.create>;
    renderer.act(() => {
      tree = renderer.create(
        <CompanionOrb accentColor="#C8A55C" size={48} isActive expression="welcome" />,
      );
    });
    expect(tree!.root.findAllByType(View).length).toBeGreaterThan(0);
    expect(tree!.toJSON().props.style).toEqual(
      expect.objectContaining({ width: 48, height: 48 }),
    );
  });

  it('hands the character everything it is asked to be', () => {
    let tree: ReturnType<typeof renderer.create>;
    renderer.act(() => {
      tree = renderer.create(
        <CompanionOrb accentColor="#C8A55C" size={64} mood="tender" form="star" talking active={false} />,
      );
    });
    expect(tree!.root.findByType('Avatar').props).toEqual(
      expect.objectContaining({ size: 64, mood: 'tender', form: 'star', talking: true, thinking: false, active: false }),
    );
  });
});
