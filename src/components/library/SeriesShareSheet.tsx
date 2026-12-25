import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, PixelRatio, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { initialWindowMetrics, SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';
import { captureRef } from 'react-native-view-shot';
import { ExportIcon } from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { CloseButton } from '@/components/ui/CloseButton';
import { PressScale } from '@/components/ui/PressScale';
import { DISABLED_OPACITY } from '@/components/ui/utils';
import { ACCENT_THEMES, DarkColors, LightColors } from '@/constants/colors';
import { FontFamily, Tracking } from '@/constants/fonts';
import { COVER_CARD } from '@/constants/palettes';
import { Corner, Radius } from '@/constants/radius';
import { Measure, Page, Size, Spacing, Stroke } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { showDialog } from '@/lib/dialog';
import { librarySeries } from '@/lib/library-sky';
import { mmkvStorage } from '@/lib/mmkv-storage';
import { plateBox, plateSvg, seriesPlate } from '@/lib/series-plate';
import { shareSeriesPicture } from '@/lib/share-series-picture';
import { smartQuotes } from '@/lib/smart-quotes';
import type { Devotional } from '@/lib/store';
import { useTheme } from '@/lib/theme';

/** What comes out, in pixels. */
const PICTURE = { width: 1080, height: 1350 };
/** The artwork is drawn at this width and scaled, so every phone shares the same picture. */
const DRAWN = 360;
const TALL = (DRAWN * PICTURE.height) / PICTURE.width;
const BACKGROUND_KEY = 'unfold.series-share-background.v1';
const flat = (color: string) => [color, color, color] as const;
const BACKGROUNDS = [
  { id: 'night', name: 'Night', colors: flat(DarkColors.background), dark: true },
  { id: 'paper', name: 'Paper', colors: flat(LightColors.background), dark: false },
  { id: 'midnight', name: 'Midnight', colors: COVER_CARD.midnight, dark: true },
  { id: 'dusk', name: 'Dusk', colors: COVER_CARD.dusk, dark: false },
  { id: 'sage', name: 'Sage', colors: COVER_CARD.sage, dark: false },
  { id: 'rose', name: 'Rose', colors: COVER_CARD.rose, dark: false },
] as const;
type Background = typeof BACKGROUNDS[number];

function Ground({ background }: { background: Background }) {
  return <LinearGradient colors={background.colors} locations={[0, 0.5, 1]} start={{ x: 0.05, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />;
}

/** The series as a picture to send: its book, the stars that rose from it and its name. */
function Portrait({ series, width, background }: { series: Devotional; width: number; background: Background }) {
  const { colors } = useTheme();
  const { figure, kept, complete, read } = useMemo(() => librarySeries(series, null), [series]);
  const theme = ACCENT_THEMES.find(({ dark, light }) => dark === colors.accent || light === colors.accent) ?? ACCENT_THEMES[0];
  const page = background.dark ? DarkColors : LightColors;
  const accent = background.dark ? theme.dark : theme.light;
  const xml = useMemo(() => {
    const { box, height } = plateBox(DRAWN, DRAWN * 0.88);
    const plate = seriesPlate({ seed: series.id, figure, kept, box });
    return `<svg viewBox="0 0 ${DRAWN} ${height}">${plateSvg(plate, { line: accent, light: accent, paper: !background.dark }, series.id)}</svg>`;
  }, [accent, background.dark, figure, kept, series.id]);
  const unit = width / DRAWN;
  const days = `${kept.length} ${kept.length === 1 ? 'day' : 'days'}`;
  return (
    <View pointerEvents="none" style={[styles.portrait, { width, height: TALL * unit, backgroundColor: background.colors[1] }]}>
      <Ground background={background} />
      <View style={{ marginTop: 10 * unit }}><SvgXml xml={xml} width={width} height={DRAWN * 0.88 * unit} /></View>
      <View style={[styles.words, { paddingHorizontal: 28 * unit, bottom: 24 * unit }]}>
        <Text allowFontScaling={false} numberOfLines={2} style={{ fontFamily: FontFamily.display, fontSize: 27 * unit, lineHeight: 32 * unit, letterSpacing: Tracking.tight, color: page.text, textAlign: 'center' }}>{smartQuotes(series.title)}</Text>
        <Text allowFontScaling={false} style={{ fontFamily: FontFamily.ui, fontSize: 11 * unit, lineHeight: 16 * unit, color: accent, marginTop: 6 * unit }}>{complete ? `${days} drew ${figure.name}` : `${read} of ${days}`}</Text>
        <Text allowFontScaling={false} style={{ fontFamily: FontFamily.display, fontSize: 13 * unit, lineHeight: 18 * unit, color: page.textMuted, marginTop: 12 * unit }}>Unfold</Text>
      </View>
    </View>
  );
}

export function SeriesShareSheet({ series, onClose }: { series: Devotional; onClose: () => void }) {
  const { reducedMotion } = useAccessibleAnimation();
  const { fontScale } = useWindowDimensions();
  const [sharing, setSharing] = useState(false);
  const close = () => { if (!sharing) onClose(); };
  return (
    <Modal visible animationType={reducedMotion ? 'none' : 'fade'} onRequestClose={close}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <Sheet key={fontScale} series={series} sharing={sharing} onSharing={setSharing} onClose={close} />
      </SafeAreaProvider>
    </Modal>
  );
}

function Sheet({ series, sharing, onSharing, onClose }: { series: Devotional; sharing: boolean; onSharing: (sharing: boolean) => void; onClose: () => void }) {
  const { colors } = useTheme();
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const [background, setBackground] = useState<Background>(() => BACKGROUNDS.find(({ id }) => id === mmkvStorage.getItem(BACKGROUND_KEY)) ?? BACKGROUNDS[0]);
  const canvas = useRef<View>(null);
  const busy = useRef(false);
  const [painted, setPainted] = useState<string | null>(null);
  const width = Math.round(Math.min(room.width - Page.gutter * 2, Measure.panel, (room.height * PICTURE.width) / PICTURE.height));
  const drawn = width > 0 ? `${background.id}-${width}` : null;

  useEffect(() => {
    if (!drawn) return;
    // The picture is taken from the screen, so it has to be painted there first.
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => setPainted(drawn)); });
    return () => cancelAnimationFrame(frame);
  }, [drawn]);
  const ready = drawn !== null && painted === drawn;

  const choose = (next: Background) => {
    setBackground(next);
    mmkvStorage.setItem(BACKGROUND_KEY, next.id);
  };
  const share = async () => {
    if (busy.current || !ready || !canvas.current) return;
    busy.current = true;
    onSharing(true);
    try {
      // iOS view-shot sizes are points. Android sizes are output pixels.
      const scale = Platform.OS === 'ios' ? PixelRatio.get() : 1;
      const result = await shareSeriesPicture(series.title, () => captureRef(canvas, {
        format: 'png', result: 'tmpfile', width: PICTURE.width / scale, height: PICTURE.height / scale,
      }));
      if (result === 'unavailable') showDialog('Sharing is unavailable', 'This device cannot open the share sheet.');
    } catch (error) {
      if (!/cancel|dismiss/i.test(error instanceof Error ? error.message : '')) showDialog('That didn’t share', 'Try again.');
    } finally {
      busy.current = false;
      onSharing(false);
    }
  };

  return (
    <SafeAreaView onAccessibilityEscape={onClose} style={[styles.sheet, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>Share its picture</Text>
        <CloseButton on="page" onPress={onClose} disabled={sharing} accessibilityLabel="Close" />
      </View>
      <ScrollView
        style={styles.sheet}
        contentContainerStyle={styles.middle}
        onLayout={({ nativeEvent: { layout } }) => setRoom({ width: layout.width, height: layout.height })}
        showsVerticalScrollIndicator={false}
      >
        {width > 0 ? (
          <View accessible accessibilityRole="image" accessibilityLabel={`${series.title}, as a picture on ${background.name.toLowerCase()}`} style={[styles.frame, { borderColor: colors.border }]}>
            <View ref={canvas} collapsable={false} style={{ width }}>
              <Portrait series={series} width={width} background={background} />
            </View>
          </View>
        ) : null}
      </ScrollView>
      <View style={styles.swatches} accessibilityRole="radiogroup" accessibilityLabel="Background">
        {BACKGROUNDS.map((option) => {
          const chosen = option.id === background.id;
          return (
            <PressScale
              key={option.id}
              disabled={sharing}
              onPress={() => choose(option)}
              accessibilityRole="radio"
              accessibilityLabel={option.name}
              accessibilityState={{ selected: chosen, disabled: sharing }}
              style={[styles.swatchTarget, sharing && { opacity: DISABLED_OPACITY }]}
            >
              <View style={[styles.ring, { borderColor: chosen ? colors.accent : 'transparent' }]}>
                <View style={[styles.swatch, { borderColor: colors.border }]}><Ground background={option} /></View>
              </View>
            </PressScale>
          );
        })}
      </View>
      <View style={styles.footer}>
        <Button
          size="hero"
          fullWidth
          haptic={false}
          icon={<ExportIcon />}
          label="Share"
          loading={!ready || sharing}
          loadingLabel="Preparing picture…"
          onPress={() => { void share(); }}
          testID="share-series-picture"
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: Page.gutter, paddingRight: Spacing['3'], paddingTop: Spacing['2'], paddingBottom: Spacing['4'] },
  title: { ...Type.line.title.headline, flex: 1 },
  middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  frame: { borderRadius: Radius.md, borderWidth: Stroke.hair, overflow: 'hidden' },
  portrait: { overflow: 'hidden' },
  words: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  swatches: { flexDirection: 'row', justifyContent: 'center', gap: Spacing['1.5'], paddingTop: Spacing['5'] },
  swatchTarget: { width: Size.touch, height: Size.touch, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 40, height: 40, padding: Spacing['1'], borderRadius: Radius.full, borderWidth: Stroke.strong },
  swatch: { flex: 1, borderRadius: Corner.cardLead, borderWidth: Stroke.hair, overflow: 'hidden' },
  footer: { width: '100%', maxWidth: Measure.panel, alignSelf: 'center', paddingHorizontal: Page.gutter, paddingVertical: Spacing['4'] },
});
