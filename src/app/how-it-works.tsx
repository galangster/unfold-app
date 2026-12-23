import { AnimatedText } from '@/components/ui/AnimatedText';
import { useState, useEffect, useCallback, useMemo, memo } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PAGE_FRAME } from '@/lib/adaptive-layout';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  withDelay,
  withSequence,
  FadeIn,
  FadeOut,
  interpolate,
  runOnJS,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { PencilSimpleIcon, HeartIcon, CheckIcon, CaretLeftIcon } from '@/components/icons';
import { PressScale } from '@/components/ui/PressScale';
import { ALL_METHOD_IDS } from '@/constants/bible-study-methods';
import { FontFamily, FontSize, Tracking, Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing, IconSize, PressOpacity } from '@/constants/spacing';
import { Duration, Ease, Loop, Narrative, beat, Delay } from '@/constants/animations';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { DarkColors, createThemedColors } from '@/constants/colors';
import { useUnfoldStore, ACCENT_THEMES } from '@/lib/store';

// ─── Page data ───────────────────────────────────────────────────

export interface FeatureCard {
  headline: string;
  body: string;
  /** The companion's own card draws the companion instead. */
  animation?: 'infinity' | 'pencil' | 'heartbeat' | 'weekCircles' | 'network' | 'openBook' | 'pulseLine';
}

export const FEATURE_PAGES: FeatureCard[] = [
  {
    headline: 'Made for no one else',
    body: 'Every word shaped by your story, your struggles, where you are right now. No one in the world will have the same experience as you.',
    animation: 'pencil',
  },
  {
    headline: 'Personal daily check-ins',
    body: "Your answers today shape tomorrow's Word.",
    animation: 'heartbeat',
  },
  {
    headline: 'Build a rhythm',
    body: 'Streaks that matter. A gentle push to show up, even when it\u2019s hard.',
    animation: 'weekCircles',
  },
  {
    headline: `${ALL_METHOD_IDS.length} Bible study methods`,
    body: 'Lectio Divina. SOAP. Ignatian reflection. Character studies. Parables. Pick the approach that fits how you learn.',
    animation: 'network',
  },
  {
    headline: 'A full Bible reader',
    body: 'Every book, chapter, and verse. Tap any scripture in your devotional to read it in context.',
    animation: 'openBook',
  },
  {
    headline: 'A real note-taking suite',
    body: 'Rich-text journal with folders, favorites, and scripture linking. Your thoughts stay with the verses that sparked them.',
    animation: 'pulseLine',
  },
  {
    headline: 'Everything in one place',
    body: 'Bible. Devotionals. Notes. No more switching between three apps to do your quiet time.',
    animation: 'infinity',
  },
];

// ─── Ambient animation components ────────────────────────────────

function PencilWriting({ accent }: { accent: string }) {
  // Single progress drives everything: 0→1 line1, 1→1.15 pause, 1.15→2.15 line2, 2.15→2.3 pause, 2.3→3.3 line3, 3.3→3.8 pause/reset
  const progress = useSharedValue(0);
  const fadeIn = useSharedValue(0);

  const LINE_LEFT = 25;
  const LINE_TOP_1 = 65;
  const LINE_GAP = 18;
  const LINE_W1 = 130;
  const LINE_W2 = 110;
  const LINE_W3 = 80;
  const ICON_SIZE = 32;
  // Pencil tip offset: position so the tip leads the line
  const TIP_OFFSET_X = ICON_SIZE * 0.15;
  const TIP_OFFSET_Y = ICON_SIZE - 8;

  useEffect(() => {
    fadeIn.value = withTiming(1, { duration: Narrative.settle });
    progress.value = withRepeat(
      withSequence(
        withTiming(1, { duration: Narrative.hold, easing: Ease.drift }),      // write line 1
        withTiming(1.15, { duration: Duration.normal }),                              // hop down
        withTiming(2.15, { duration: Narrative.sweep, easing: Ease.drift }),    // write line 2
        withTiming(2.3, { duration: Duration.normal }),                               // hop down
        withTiming(3.3, { duration: Narrative.linger, easing: Ease.drift }),     // write line 3
        withTiming(3.8, { duration: Narrative.linger }),                                        // pause before restart
      ),
      -1,
      false,
    );
  }, []);

  const line1Style = useAnimatedStyle(() => {
    const w = interpolate(progress.value, [0, 1], [0, LINE_W1], 'clamp');
    return {
      width: w,
      opacity: w > 0 ? 0.5 : 0,
    };
  });
  const line2Style = useAnimatedStyle(() => {
    const w = interpolate(progress.value, [1.15, 2.15], [0, LINE_W2], 'clamp');
    return {
      width: w,
      opacity: w > 0 ? 0.5 : 0,
    };
  });
  const line3Style = useAnimatedStyle(() => {
    const w = interpolate(progress.value, [2.3, 3.3], [0, LINE_W3], 'clamp');
    return {
      width: w,
      opacity: w > 0 ? 0.5 : 0,
    };
  });

  const pencilStyle = useAnimatedStyle(() => {
    const p = progress.value;
    let x: number;
    let y: number;

    if (p <= 1) {
      // Writing line 1
      x = LINE_LEFT + interpolate(p, [0, 1], [0, LINE_W1]);
      y = LINE_TOP_1;
    } else if (p <= 1.15) {
      // Hopping to line 2
      x = LINE_LEFT + interpolate(p, [1, 1.15], [LINE_W1, 0]);
      y = LINE_TOP_1 + interpolate(p, [1, 1.15], [0, LINE_GAP]);
    } else if (p <= 2.15) {
      // Writing line 2
      x = LINE_LEFT + interpolate(p, [1.15, 2.15], [0, LINE_W2]);
      y = LINE_TOP_1 + LINE_GAP;
    } else if (p <= 2.3) {
      // Hopping to line 3
      x = LINE_LEFT + interpolate(p, [2.15, 2.3], [LINE_W2, 0]);
      y = LINE_TOP_1 + LINE_GAP + interpolate(p, [2.15, 2.3], [0, LINE_GAP]);
    } else if (p <= 3.3) {
      // Writing line 3
      x = LINE_LEFT + interpolate(p, [2.3, 3.3], [0, LINE_W3]);
      y = LINE_TOP_1 + LINE_GAP * 2;
    } else {
      // Pause / fade
      x = LINE_LEFT + LINE_W3;
      y = LINE_TOP_1 + LINE_GAP * 2;
    }

    return {
      opacity: fadeIn.value * (p <= 3.3 ? 1 : interpolate(p, [3.3, 3.8], [1, 0.3])),
      transform: [
        { translateX: x + TIP_OFFSET_X - ICON_SIZE * 0.3 },
        { translateY: y - TIP_OFFSET_Y },
      ],
    };
  });

  return (
    <View style={{ width: 180, height: 180 }}>
      {/* Written lines */}
      <Animated.View style={[{ position: 'absolute', left: LINE_LEFT, top: LINE_TOP_1, height: 3, borderRadius: Radius.full, backgroundColor: accent }, line1Style]} />
      <Animated.View style={[{ position: 'absolute', left: LINE_LEFT, top: LINE_TOP_1 + LINE_GAP, height: 3, borderRadius: Radius.full, backgroundColor: accent }, line2Style]} />
      <Animated.View style={[{ position: 'absolute', left: LINE_LEFT, top: LINE_TOP_1 + LINE_GAP * 2, height: 3, borderRadius: Radius.full, backgroundColor: accent }, line3Style]} />
      {/* Pencil icon — tip tracks end of current line */}
      <Animated.View style={[{ position: 'absolute' }, pencilStyle]}>
        <PencilSimpleIcon size={ICON_SIZE} color={accent} weight="light" />
      </Animated.View>
    </View>
  );
}

function WeekCircleDay({ accent, delay, resetKey }: { accent: string; delay: number; resetKey: number }) {
  const fill = useSharedValue(0);
  const checkScale = useSharedValue(0);

  useEffect(() => {
    fill.value = 0;
    checkScale.value = 0;
    fill.value = withDelay(delay, withTiming(1, { duration: Duration.slow, easing: Ease.drift }));
    checkScale.value = withDelay(delay + beat(1), withSequence(
      withTiming(1, { duration: Duration.normal, easing: Ease.out }),
    ));
  }, [resetKey]);

  const bgStyle = useAnimatedStyle(() => ({
    opacity: interpolate(fill.value, [0, 1], [0.4, 1]),
    transform: [{ scale: interpolate(fill.value, [0, 0.5, 1], [1, 1.08, 1]) }],
  }));

  const checkStyle = useAnimatedStyle(() => ({
    opacity: checkScale.value > 0 ? 1 : 0,
    transform: [{ scale: checkScale.value }],
  }));

  return (
    <Animated.View style={[{ width: 30, height: 30, borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: accent }, bgStyle]}>
      <Animated.View style={checkStyle}>
        <CheckIcon size={IconSize.md} color={accent} weight="bold" />
      </Animated.View>
    </Animated.View>
  );
}

function WeekCircles({ accent }: { accent: string }) {
  const [resetKey, setResetKey] = useState(0);

  useEffect(() => {
    // Total animation: 7 circles * 400ms stagger + 1500ms hold + 500ms gap = ~5800ms
    const interval = setInterval(() => {
      setResetKey((k) => k + 1);
    }, 5800);
    return () => clearInterval(interval);
  }, []);

  const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

  return (
    <View style={{ width: 280, height: 100, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ flexDirection: 'row', gap: Spacing[2], alignItems: 'center' }}>
        {DAYS.map((day, i) => (
          <View key={i} style={{ alignItems: 'center', gap: Spacing['1.5'] }}>
            <WeekCircleDay accent={accent} delay={i * 400} resetKey={resetKey} />
            <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.micro, color: accent }}>{day}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function OpenBook({ accent }: { accent: string }) {
  const open = useSharedValue(0);

  useEffect(() => {
    open.value = withRepeat(
      withSequence(
        withTiming(1, { duration: Narrative.sweep, easing: Ease.out }),
        withTiming(1, { duration: Narrative.hold }), // hold open
        withTiming(0, { duration: Narrative.linger, easing: Ease.drift }),
        withTiming(0, { duration: Narrative.reveal }), // hold closed
      ),
      -1,
      false,
    );
  }, []);

  const COVER_W = 50;
  const COVER_H = 70;
  const SPINE_W = 6;

  // Left cover hinges from its right edge
  const leftCover = useAnimatedStyle(() => ({
    transform: [
      { perspective: 600 },
      { rotateY: `${interpolate(open.value, [0, 1], [0, -55])}deg` },
    ],
  }));
  // Right cover hinges from its left edge
  const rightCover = useAnimatedStyle(() => ({
    transform: [
      { perspective: 600 },
      { rotateY: `${interpolate(open.value, [0, 1], [0, 55])}deg` },
    ],
  }));
  // Pages visible when open
  const pagesOpacity = useAnimatedStyle(() => ({
    opacity: interpolate(open.value, [0, 0.3, 1], [0, 0.3, 0.6]),
  }));
  // Text lines on pages
  const linesOpacity = useAnimatedStyle(() => ({
    opacity: interpolate(open.value, [0, 0.5, 1], [0, 0, 0.5]),
  }));
  // Subtle glow when fully open
  const glowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(open.value, [0, 0.7, 1], [0, 0, 0.15]),
    transform: [{ scale: interpolate(open.value, [0, 1], [0.5, 1.2]) }],
  }));

  return (
    <View style={{ width: 180, height: 180, alignItems: 'center', justifyContent: 'center' }}>
      {/* Subtle glow */}
      <Animated.View style={[{
        position: 'absolute', width: 80, height: 80, borderRadius: Radius.full, backgroundColor: accent,
      }, glowStyle]} />

      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {/* Left cover */}
        <Animated.View style={[{
          width: COVER_W, height: COVER_H,
          backgroundColor: accent, opacity: 0.2,
          borderTopLeftRadius: Radius.xs, borderBottomLeftRadius: Radius.xs,
          borderWidth: 1.5, borderColor: accent,
          transformOrigin: 'right center',
        }, leftCover]}>
          {/* Page inside left cover */}
          <Animated.View style={[{
            position: 'absolute', right: 3, top: 6, bottom: 6, left: 6,
            backgroundColor: accent, borderRadius: Radius.bar,
          }, pagesOpacity]}>
            {/* Text lines */}
            <Animated.View style={linesOpacity}>
              <View style={{ marginTop: Spacing[2], marginHorizontal: Spacing[1], gap: Spacing['1.5'] }}>
                <View style={{ height: 1.5, backgroundColor: accent, opacity: 0.6, width: '90%', borderRadius: Radius.full }} />
                <View style={{ height: 1.5, backgroundColor: accent, opacity: 0.6, width: '70%', borderRadius: Radius.full }} />
                <View style={{ height: 1.5, backgroundColor: accent, opacity: 0.6, width: '80%', borderRadius: Radius.full }} />
                <View style={{ height: 1.5, backgroundColor: accent, opacity: 0.6, width: '50%', borderRadius: Radius.full }} />
              </View>
            </Animated.View>
          </Animated.View>
        </Animated.View>

        {/* Spine */}
        <View style={{
          width: SPINE_W, height: COVER_H,
          backgroundColor: accent, opacity: 0.4,
        }} />

        {/* Right cover */}
        <Animated.View style={[{
          width: COVER_W, height: COVER_H,
          backgroundColor: accent, opacity: 0.2,
          borderTopRightRadius: Radius.xs, borderBottomRightRadius: Radius.xs,
          borderWidth: 1.5, borderColor: accent,
          transformOrigin: 'left center',
        }, rightCover]}>
          {/* Page inside right cover */}
          <Animated.View style={[{
            position: 'absolute', left: 3, top: 6, bottom: 6, right: 6,
            backgroundColor: accent, borderRadius: Radius.bar,
          }, pagesOpacity]}>
            <Animated.View style={linesOpacity}>
              <View style={{ marginTop: Spacing[2], marginHorizontal: Spacing[1], gap: Spacing['1.5'] }}>
                <View style={{ height: 1.5, backgroundColor: accent, opacity: 0.6, width: '85%', borderRadius: Radius.full }} />
                <View style={{ height: 1.5, backgroundColor: accent, opacity: 0.6, width: '95%', borderRadius: Radius.full }} />
                <View style={{ height: 1.5, backgroundColor: accent, opacity: 0.6, width: '60%', borderRadius: Radius.full }} />
                <View style={{ height: 1.5, backgroundColor: accent, opacity: 0.6, width: '75%', borderRadius: Radius.full }} />
              </View>
            </Animated.View>
          </Animated.View>
        </Animated.View>
      </View>
    </View>
  );
}

function PulseLine({ accent }: { accent: string }) {
  const pulse = useSharedValue(0);

  useEffect(() => {
    pulse.value = withRepeat(
      withTiming(1, { duration: Loop.float, easing: Ease.loop }),
      -1,
      true,
    );
  }, []);

  // Create a traveling pulse dot along a sine wave
  const WAVE_WIDTH = 200;
  const WAVE_HEIGHT = 60;
  const NUM_POINTS = 30;

  return (
    <View style={{ width: WAVE_WIDTH, height: 180, alignItems: 'center', justifyContent: 'center' }}>
      {Array.from({ length: NUM_POINTS }).map((_, i) => (
        <PulsePoint key={i} index={i} total={NUM_POINTS} accent={accent} pulse={pulse} width={WAVE_WIDTH} height={WAVE_HEIGHT} />
      ))}
    </View>
  );
}

function PulsePoint({ index, total, accent, pulse, width, height }: {
  index: number; total: number; accent: string;
  pulse: { value: number }; width: number; height: number;
}) {
  const x = (index / (total - 1)) * width;
  // Sine wave shape
  const baseY = Math.sin((index / (total - 1)) * Math.PI * 3) * (height / 2);

  const style = useAnimatedStyle(() => {
    // Traveling glow: pulse.value goes 0→1, light up points near the pulse position
    const pulseX = pulse.value * width;
    const dist = Math.abs(x - pulseX);
    const glow = interpolate(dist, [0, 30, 60], [1, 0.4, 0.1], 'clamp');
    return {
      opacity: glow,
      transform: [{ scale: interpolate(glow, [0.1, 0.4, 1], [0.6, 0.8, 1.2]) }],
    };
  });

  return (
    <Animated.View style={[{
      position: 'absolute',
      left: x - 2.5,
      top: 90 + baseY - 2.5,
      width: 5,
      height: 5,
      borderRadius: Radius.full,
      backgroundColor: accent,
    }, style]} />
  );
}

// 10 nodes in a network that connect and glow sequentially
const NETWORK_NODES = [
  { x: 90, y: 20 },
  { x: 155, y: 35 },
  { x: 35, y: 55 },
  { x: 120, y: 65 },
  { x: 60, y: 100 },
  { x: 170, y: 90 },
  { x: 20, y: 140 },
  { x: 100, y: 135 },
  { x: 155, y: 145 },
  { x: 75, y: 170 },
];

// Pre-computed edges (pairs of node indices that connect)
const NETWORK_EDGES: [number, number][] = [
  [0, 1], [0, 3], [2, 0], [2, 4], [3, 1], [3, 5],
  [4, 3], [4, 7], [5, 8], [6, 4], [6, 7], [7, 8], [7, 9], [9, 6],
];

function NetworkNode({ accent, x, y, delay }: { accent: string; x: number; y: number; delay: number }) {
  const glow = useSharedValue(0);

  useEffect(() => {
    glow.value = withDelay(delay, withRepeat(
      withSequence(
        withTiming(1, { duration: Narrative.reveal, easing: Ease.drift }),
        withTiming(0.3, { duration: Loop.drift, easing: Ease.loop }),
      ),
      -1,
      true,
    ));
  }, []);

  const nodeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(glow.value, [0, 0.3, 1], [0.2, 0.4, 1]),
    transform: [{ scale: interpolate(glow.value, [0, 0.3, 1], [0.8, 1, 1.3]) }],
  }));

  const glowBgStyle = useAnimatedStyle(() => ({
    opacity: interpolate(glow.value, [0, 0.3, 1], [0, 0, 0.3]),
    transform: [{ scale: interpolate(glow.value, [0, 1], [1, 2.5]) }],
  }));

  return (
    <>
      <Animated.View style={[{
        position: 'absolute', left: x - 10, top: y - 10,
        width: 20, height: 20, borderRadius: Radius.full, backgroundColor: accent,
      }, glowBgStyle]} />
      <Animated.View style={[{
        position: 'absolute', left: x - 4, top: y - 4,
        width: 8, height: 8, borderRadius: Radius.full, backgroundColor: accent,
      }, nodeStyle]} />
    </>
  );
}

function NetworkEdge({ accent, x1, y1, x2, y2, delay }: { accent: string; x1: number; y1: number; x2: number; y2: number; delay: number }) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withDelay(delay, withRepeat(
      withSequence(
        withTiming(1, { duration: Narrative.settle, easing: Ease.drift }),
        withTiming(0.2, { duration: Loop.drift, easing: Ease.loop }),
      ),
      -1,
      true,
    ));
  }, []);

  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.sqrt(dx * dx + dy * dy);
  const angle = Math.atan2(dy, dx) * (180 / Math.PI);

  const lineStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.2, 1], [0, 0.1, 0.35]),
  }));

  return (
    <Animated.View style={[{
      position: 'absolute',
      left: x1,
      top: y1 - 0.5,
      width: length,
      height: 1,
      backgroundColor: accent,
      transformOrigin: 'left center',
      transform: [{ rotate: `${angle}deg` }],
    }, lineStyle]} />
  );
}

function NetworkNodes({ accent }: { accent: string }) {
  return (
    <View style={{ width: 200, height: 200 }}>
      {NETWORK_EDGES.map(([a, b], i) => (
        <NetworkEdge
          key={`e${i}`}
          accent={accent}
          x1={NETWORK_NODES[a].x}
          y1={NETWORK_NODES[a].y}
          x2={NETWORK_NODES[b].x}
          y2={NETWORK_NODES[b].y}
          delay={Math.min(a, b) * 300}
        />
      ))}
      {NETWORK_NODES.map((n, i) => (
        <NetworkNode key={`n${i}`} accent={accent} x={n.x} y={n.y} delay={i * 300} />
      ))}
    </View>
  );
}

function BeatingHeart({ accent }: { accent: string }) {
  const beat = useSharedValue(0);

  useEffect(() => {
    // Realistic heartbeat: quick double-pump, then rest
    beat.value = withRepeat(
      withSequence(
        withTiming(1, { duration: Duration.fast, easing: Ease.drift }),
        withTiming(0.3, { duration: Duration.instant, easing: Ease.drift }),
        withTiming(0.8, { duration: Duration.fast, easing: Ease.drift }),
        withTiming(0, { duration: Duration.slow, easing: Ease.loop }),
        withTiming(0, { duration: Narrative.reveal }), // rest
      ),
      -1,
      false,
    );
  }, []);

  const heartStyle = useAnimatedStyle(() => {
    const scale = interpolate(beat.value, [0, 0.3, 0.8, 1], [1, 1.02, 1.12, 1.18]);
    return {
      transform: [{ scale }],
    };
  });

  const glowStyle = useAnimatedStyle(() => {
    const scale = interpolate(beat.value, [0, 0.3, 0.8, 1], [1, 1.1, 1.35, 1.5]);
    const opacity = interpolate(beat.value, [0, 0.3, 0.8, 1], [0.05, 0.1, 0.2, 0.3]);
    return {
      transform: [{ scale }],
      opacity,
    };
  });

  return (
    <View style={{ width: 180, height: 180, alignItems: 'center', justifyContent: 'center' }}>
      {/* Glow behind heart */}
      <Animated.View
        style={[{
          position: 'absolute',
          width: 120,
          height: 120,
          borderRadius: Radius.full,
          backgroundColor: accent,
        }, glowStyle]}
      />
      {/* Heart icon */}
      <Animated.View style={heartStyle}>
        <HeartIcon size={IconSize['7xl']} color={accent} weight="fill" />
      </Animated.View>
    </View>
  );
}

// Pre-compute infinity (lemniscate) path points once
const INFINITY_NUM_POINTS = 48;
const INFINITY_SCALE = 60;
const INFINITY_POINTS: { x: number; y: number }[] = [];
for (let i = 0; i < INFINITY_NUM_POINTS; i++) {
  const t = (i / INFINITY_NUM_POINTS) * Math.PI * 2;
  const denom = 1 + Math.sin(t) * Math.sin(t);
  INFINITY_POINTS.push({
    x: (INFINITY_SCALE * Math.cos(t)) / denom,
    y: (INFINITY_SCALE * Math.sin(t) * Math.cos(t)) / denom,
  });
}

function InfinityDot({ accent, x, y, index, total, trace }: {
  accent: string; x: number; y: number; index: number; total: number;
  trace: { value: number };
}) {
  const style = useAnimatedStyle(() => {
    // trace.value is 0..1, representing the glow position along the path
    const tracePos = trace.value * total;
    // Wrap-aware distance so the glow smoothly crosses the loop point
    let dist = Math.abs(index - tracePos);
    if (dist > total / 2) dist = total - dist;
    // Glow falloff: bright near trace, dim far away
    const glow = interpolate(dist, [0, 4, 10, total / 2], [1, 0.6, 0.2, 0.08], 'clamp');
    return {
      opacity: glow,
      transform: [{ scale: interpolate(glow, [0.08, 0.6, 1], [0.5, 0.8, 1.3]) }],
    };
  });

  return (
    <Animated.View style={[{
      position: 'absolute',
      left: 90 + x - 3,
      top: 90 + y - 3,
      width: 6,
      height: 6,
      borderRadius: Radius.full,
      backgroundColor: accent,
    }, style]} />
  );
}

function InfinityIcon({ accent }: { accent: string }) {
  const trace = useSharedValue(0);
  const breathe = useSharedValue(0);

  useEffect(() => {
    // Continuous path trace — smooth loop, no bounce
    trace.value = withRepeat(
      withTiming(1, { duration: Loop.tide, easing: Ease.loop }),
      -1,
      false,
    );
    // Gentle breathing scale
    breathe.value = withRepeat(
      withTiming(1, { duration: Loop.float, easing: Ease.loop }),
      -1,
      true,
    );
  }, []);

  const containerStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(breathe.value, [0, 1], [0.95, 1.05]) }],
  }));

  // Glow dot — larger, follows the exact trace position
  const glowStyle = useAnimatedStyle(() => {
    const idx = trace.value * INFINITY_NUM_POINTS;
    const floor = Math.floor(idx) % INFINITY_NUM_POINTS;
    const ceil = (floor + 1) % INFINITY_NUM_POINTS;
    const frac = idx - Math.floor(idx);
    const gx = INFINITY_POINTS[floor].x * (1 - frac) + INFINITY_POINTS[ceil].x * frac;
    const gy = INFINITY_POINTS[floor].y * (1 - frac) + INFINITY_POINTS[ceil].y * frac;
    return {
      opacity: 0.25,
      transform: [
        { translateX: 90 + gx - 16 },
        { translateY: 90 + gy - 16 },
        { scale: interpolate(breathe.value, [0, 1], [0.8, 1.2]) },
      ],
    };
  });

  return (
    <View style={{ width: 180, height: 180, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={containerStyle}>
        <View style={{ width: 180, height: 180 }}>
          {/* Soft glow that follows the trace point */}
          <Animated.View style={[{
            position: 'absolute',
            width: 32,
            height: 32,
            borderRadius: Radius.full,
            backgroundColor: accent,
          }, glowStyle]} />
          {/* Path dots */}
          {INFINITY_POINTS.map((pt, i) => (
            <InfinityDot
              key={i}
              accent={accent}
              x={pt.x}
              y={pt.y}
              index={i}
              total={INFINITY_NUM_POINTS}
              trace={trace}
            />
          ))}
        </View>
      </Animated.View>
    </View>
  );
}

// ─── Animated text reveal ─────────────────────────────────────────

export const EASE_TEXT = Ease.out;

export function FeatureRevealWord({ word, delay, color, style, reducedMotion = false }: { word: string; delay: number; color: string; style: any; reducedMotion?: boolean }) {
  const opacity = useSharedValue(reducedMotion ? 1 : 0);
  const translateY = useSharedValue(reducedMotion ? 0 : 14);

  useEffect(() => {
    if (reducedMotion) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    opacity.value = 0;
    translateY.value = 14;
    opacity.value = withDelay(delay, withTiming(1, { duration: Narrative.settle, easing: EASE_TEXT }));
    translateY.value = withDelay(delay, withTiming(0, { duration: Narrative.settle, easing: EASE_TEXT }));
  }, [delay, opacity, reducedMotion, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.Text accessible={false} importantForAccessibility="no" style={[style, { color }, animStyle]}>
      {word}{' '}
    </Animated.Text>
  );
}

export const AnimatedHeadline = memo(function AnimatedHeadline({ text, color, pageKey, reducedMotion = false }: { text: string; color: string; pageKey: number; reducedMotion?: boolean }) {
  const words = useMemo(() => text.split(' '), [text]);

  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={text}
      style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start' }}
    >
      {words.map((word, i) => (
        <FeatureRevealWord
          key={`${pageKey}-${i}`}
          word={word}
          delay={beat(1) + i * Delay.sm}
          color={color}
          reducedMotion={reducedMotion}
          style={{
            fontFamily: FontFamily.display,
            fontSize: FontSize.headline,
            letterSpacing: Tracking.snug,
            lineHeight: Leading[36],
          }}
        />
      ))}
    </View>
  );
});

export function AnimatedBody({ text, color, pageKey, reducedMotion = false }: { text: string; color: string; pageKey: number; reducedMotion?: boolean }) {
  const opacity = useSharedValue(reducedMotion ? 1 : 0);
  const translateY = useSharedValue(reducedMotion ? 0 : 10);
  const wordCount = text.split(' ').length;
  // Body fades in after all headline words have revealed
  const bodyDelay = 300 + wordCount * 70 + 200;

  useEffect(() => {
    if (reducedMotion) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    opacity.value = 0;
    translateY.value = 10;
    opacity.value = withDelay(bodyDelay, withTiming(1, { duration: Narrative.settle, easing: EASE_TEXT }));
    translateY.value = withDelay(bodyDelay, withTiming(0, { duration: Narrative.settle, easing: EASE_TEXT }));
  }, [bodyDelay, opacity, pageKey, reducedMotion, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <AnimatedText
      style={[
        {
          fontFamily: FontFamily.body,
          fontSize: FontSize.base,
          color,
          textAlign: 'left',
          lineHeight: Leading[24],
        },
        animStyle,
      ]}
    >
      {text}
    </AnimatedText>
  );
}

export function CardAnimation({ type, accent, reducedMotion = false }: { type: FeatureCard['animation']; accent: string; reducedMotion?: boolean }) {
  if (reducedMotion) return null;
  switch (type) {
    case 'pencil': return <PencilWriting accent={accent} />;
    case 'heartbeat': return <BeatingHeart accent={accent} />;
    case 'weekCircles': return <WeekCircles accent={accent} />;
    case 'network': return <NetworkNodes accent={accent} />;
    case 'openBook': return <OpenBook accent={accent} />;
    case 'pulseLine': return <PulseLine accent={accent} />;
    case 'infinity': return <InfinityIcon accent={accent} />;
    default: return null;
  }
}

// ─── Main screen ─────────────────────────────────────────────────

export default function HowItWorksScreen() {
  const router = useRouter();
  const { fontScale } = useWindowDimensions();
  const { reducedMotion } = useAccessibleAnimation();
  const accentThemeId = useUnfoldStore((s) => s.user?.accentTheme ?? 'gold');

  const colors = useMemo(() => {
    const accentTheme = ACCENT_THEMES.find((t) => t.id === accentThemeId);
    const accent = accentTheme ? accentTheme.dark : DarkColors.accent;
    return createThemedColors(DarkColors, accent);
  }, [accentThemeId]);

  const [currentPage, setCurrentPage] = useState(0);

  const isLastPage = currentPage === FEATURE_PAGES.length - 1;

  const navigateToOnboarding = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.replace('/onboarding');
  }, [router]);

  // Last page uses the Continue button like all other pages (no auto-advance)

  const handleSkip = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.replace('/onboarding');
  }, [router]);

  const handleContinue = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (isLastPage) {
      navigateToOnboarding();
    } else {
      setCurrentPage((p) => p + 1);
    }
  }, [isLastPage, navigateToOnboarding]);

  // Swipe left/right to navigate pages (gesture handler — no scroll API needed)
  const handleSwipeLeft = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCurrentPage((p) => Math.min(p + 1, FEATURE_PAGES.length - 1));
  }, []);

  const handleSwipeRight = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCurrentPage((p) => Math.max(p - 1, 0));
  }, []);

  const swipeGesture = Gesture.Pan()
    .activeOffsetX([-30, 30])
    .failOffsetY([-15, 15])
    .onEnd((e) => {
      'worklet';
      if (e.translationX < -50) {
        runOnJS(handleSwipeLeft)();
      } else if (e.translationX > 50) {
        runOnJS(handleSwipeRight)();
      }
    });

  const safePage = Math.min(currentPage, FEATURE_PAGES.length - 1);
  const page = FEATURE_PAGES[safePage];

  return (
    // This tour is dark in every theme, so it paints its own ground. Without it a
    // light phone shows the near-white copy on cream.
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom', 'left', 'right']}>
        {/* Header */}
        <View style={[PAGE_FRAME, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: Spacing['4'], paddingTop: Spacing['2'], minHeight: 44 }]}>
          {currentPage > 0 ? (
            <PressScale
              activeOpacity={PressOpacity.default}
              onPress={handleSwipeRight}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={{ width: 40, height: 40, justifyContent: 'center', alignItems: 'center' }}
              accessibilityLabel="Go back"
              accessibilityRole="button"
            >
              <CaretLeftIcon size={IconSize['2xl']} color={colors.textMuted} weight="light" />
            </PressScale>
          ) : (
            <View style={{ width: 40, height: 40 }} />
          )}
          <TouchableOpacity
            activeOpacity={PressOpacity.default}
            onPress={handleSkip}
            accessibilityRole="button"
            accessibilityLabel="Skip introduction"
            style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text key={`skip-font-${fontScale}`} style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.subhead, color: colors.textMuted }}>
              Skip
            </Text>
          </TouchableOpacity>
        </View>

        {/* Swipeable pages — state-driven (no scroll API, guaranteed to work) */}
        <GestureDetector gesture={swipeGesture}>
          <View style={{ flex: 1 }}>
            <Animated.View
              key={currentPage}
              entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal)}
              exiting={reducedMotion ? undefined : FadeOut.duration(Duration.fast)}
              style={StyleSheet.absoluteFill}
            >
              <ScrollView style={{ flex: 1 }} contentContainerStyle={[PAGE_FRAME, { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: Spacing['8'], paddingVertical: Spacing['6'] }]}>
                <View style={{ alignItems: 'center', gap: Spacing[9], alignSelf: 'stretch' }}>
                  <View>
                    <CardAnimation type={page.animation} accent={colors.accent} reducedMotion={reducedMotion} />
                  </View>

                  <View style={{ gap: Spacing[3], alignSelf: 'stretch' }}>
                    <AnimatedHeadline
                      key={`feature-headline-${fontScale}`}
                      text={page.headline}
                      color={colors.text}
                      pageKey={currentPage}
                      reducedMotion={reducedMotion}
                    />

                    <AnimatedBody
                      key={`feature-body-${fontScale}`}
                      text={page.body}
                      color={colors.textMuted}
                      pageKey={currentPage}
                      reducedMotion={reducedMotion}
                    />
                  </View>
                </View>
              </ScrollView>
            </Animated.View>
          </View>
        </GestureDetector>

        {/* Bottom: page dots + continue button */}
        <View style={[PAGE_FRAME, { paddingHorizontal: Spacing['6'], paddingBottom: Spacing['6'] }]}>
          {/* Page dots */}
          <View
            accessible
            accessibilityRole="text"
            accessibilityLabel={`Step ${currentPage + 1} of ${FEATURE_PAGES.length}`}
            style={{ flexDirection: 'row', justifyContent: 'flex-start', alignItems: 'center', gap: Spacing['1.5'], marginBottom: Spacing['6'] }}
          >
            {FEATURE_PAGES.map((_, index) => (
              <View
                key={index}
                accessible={false}
                importantForAccessibility="no"
                style={{
                  width: index === currentPage ? 20 : 6,
                  height: 6,
                  borderRadius: Radius.full,
                  backgroundColor: index <= currentPage ? colors.accent : colors.border,
                }}
              />
            ))}
          </View>

          {/* Continue button */}
          <PressScale
            activeOpacity={PressOpacity.default}
            onPress={handleContinue}
            accessibilityRole="button"
            accessibilityLabel={isLastPage ? 'Get started' : 'Continue'}
          >
            <View
              style={{
                paddingVertical: Spacing['4'],
                borderRadius: Radius.md,
                alignItems: 'center',
                backgroundColor: colors.accent,
              }}
            >
              <Text
                key={`continue-font-${fontScale}`}
                style={{
                  fontFamily: FontFamily.uiMedium,
                  fontSize: FontSize.base,
                  color: colors.background,
                  letterSpacing: Tracking.wide,
                }}
              >
                {isLastPage ? 'Get started' : 'Continue'}
              </Text>
            </View>
          </PressScale>
        </View>
      </SafeAreaView>
    </View>
  );
}
