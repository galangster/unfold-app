/** @jsxImportSource react */
import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { CloseButton } from '@/components/ui/CloseButton';
import { SheetFrame } from '@/components/ui/SheetFrame';
import { SheetHandle } from '@/components/ui/SheetHandle';
import { useSheetDrag, useSheetMotion } from '@/components/ui/useSheetMotion';
import { Layer, Measure, Page, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import {
  dismissAnnouncementPages,
  recordAnnouncement,
  type FeatureAnnouncementPage,
} from '@/lib/feature-announcements';
import { useTheme } from '@/lib/theme';
import { AmbientText } from './AmbientText';

/** What is new in this version, one page at a time. Closing it settles every page. */
export function FeatureAnnouncement({
  visible,
  pages,
  onClose,
}: {
  visible: boolean;
  pages: readonly FeatureAnnouncementPage[];
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height, fontScale } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const headingRef = useRef<React.ElementRef<typeof AmbientText>>(null);
  const page = pages[Math.min(index, Math.max(pages.length - 1, 0))];
  const last = pages.length === 0 || index >= pages.length - 1;

  useEffect(() => {
    if (visible) setIndex(0);
  }, [visible, pages]);

  useEffect(() => {
    if (!visible || !page) return;
    recordAnnouncement(page.id, 'seen');
    const frame = requestAnimationFrame(() => {
      const handle = findNodeHandle(headingRef.current);
      if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
    });
    return () => cancelAnimationFrame(frame);
  }, [page, visible]);

  const sheetMotion = useSheetMotion({ visible, reducedMotion });
  const close = () => sheetMotion.slideOut(() => {
    dismissAnnouncementPages(pages.slice(index + 1).map((item) => item.id));
    onClose();
  });
  const dragGesture = useSheetDrag(sheetMotion, close);

  return (
    <SheetFrame
      visible={visible}
      motion={sheetMotion}
      onDismiss={close}
      maxHeight={height - insets.top - 16}
      style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, Spacing['5']) }]}
    >
      <GestureDetector gesture={dragGesture}>
        <SheetHandle style={styles.handle} />
      </GestureDetector>
      <CloseButton
        accessibilityLabel="Close announcement"
        onPress={close}
        style={styles.close}
      />
      {pages.length > 1 ? (
        <AmbientText
          accessibilityRole="text"
          accessibilityLabel={`Page ${index + 1} of ${pages.length}`}
          style={[styles.count, { color: colors.textMuted }]}
        >
          {index + 1} of {pages.length}
        </AmbientText>
      ) : null}
      <ScrollView
        key={page?.id}
        bounces={false}
        showsVerticalScrollIndicator={false}
        style={{ maxHeight: Math.max(160, height - insets.top - insets.bottom - 120), flexShrink: 1 }}
      >
        {page ? (
          <>
            <AmbientText
              ref={headingRef}
              accessibilityRole="header"
              style={[styles.heading, { color: colors.text, maxWidth: Measure.caption * Math.min(fontScale, 2) }]}
            >
              {page.title}
            </AmbientText>
            <AmbientText style={[styles.body, { color: colors.textMuted }]}>
              {page.body}
            </AmbientText>
            <Button
              size="lg"
              haptic={false}
              label={last ? 'Done' : 'Next'}
              onPress={() => (last ? close() : setIndex((current) => current + 1))}
              style={styles.next}
            />
          </>
        ) : null}
      </ScrollView>
    </SheetFrame>
  );
}

const styles = StyleSheet.create({
  sheet: {
    paddingHorizontal: Page.gutter,
  },
  handle: { paddingBottom: Spacing[5] },
  close: { position: 'absolute', zIndex: Layer.above, right: Spacing['3'], top: Spacing['4'] },
  count: {
    paddingRight: Spacing[12],
    ...Type.line.text.xs,
    marginBottom: Spacing['3.5'],
  },
  heading: {
    ...Type.block.title.hero,
    marginBottom: Spacing[4],
  },
  body: { ...Type.read.text.subhead },
  next: { marginTop: Spacing[7] },
});
