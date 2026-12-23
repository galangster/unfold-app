/**
 * CreateFolderSheet — Modal bottom sheet for creating a new notebook folder.
 *
 * Uses React Native Modal for reliability across all screen contexts.
 * TextInput for folder name, optional color selection, Create button.
 * Sheet is fully opaque and renders above all other UI elements.
 *
 * ANIMATION STORYBOARD
 *
 *    0ms   Modal mounts, sheet starts at translateY = OFFSCREEN
 *   16ms   Sheet springs up to rest position (spring: damping 22, stiffness 220)
 *  ~350ms  Sheet settled, input auto-focuses
 *
 *  DISMISS (swipe or tap):
 *    0ms   Sheet slides down (withTiming 180ms)
 *  180ms   onClose() fires, Modal unmounts
 */

import { useEffect, useRef, useCallback, useState } from 'react';
import {
  View,
  TouchableOpacity,
  TextInput,
  Modal,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  ScrollView,
  type LayoutChangeEvent,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { GestureHandlerRootView, GestureDetector } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import {
  adaptiveFrameStyle,
  adaptiveSafeGutterStyle,
  keyboardAdjustedSheetBodyMaxHeight,
  keyboardAdjustedSheetMaxHeight,
  keyboardAdjustedSheetPaddingBottom,
} from '@/lib/adaptive-layout';
import * as Haptics from 'expo-haptics';
import { CheckIcon, FolderSimplePlusIcon, XIcon } from '@/components/icons';
import { FontFamily, FontSize } from '@/constants/fonts';
import { Typography } from '@/constants/typography';
import { elevated } from '@/constants/shadows';
import { useTheme } from '@/lib/theme';
import { ACCENT_THEMES } from '@/lib/store';
import { DarkColors } from '@/constants/colors';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { Button } from '@/components/ui';
import { PressScale } from '@/components/ui/PressScale';
import { SheetHandle } from '@/components/ui/SheetHandle';
import { SheetScrim } from '@/components/ui/SheetScrim';
import { getCreateFolderInputLayout } from '@/lib/create-folder-input-layout';
import { useSheetDrag, useSheetMotion } from '@/components/ui/useSheetMotion';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Input } from '@/components/ui/Input';

// ---------------------------------------------------------------------------
// Animation config
// ---------------------------------------------------------------------------


// ---------------------------------------------------------------------------
// Preset color options
// ---------------------------------------------------------------------------

// Folder swatches reuse the brand accent palette (single source of truth in
// ACCENT_THEMES) so a folder color can never drift into an off-palette candy
// hex — the hardcoded set above was just the accent dark-variants copied by hand
// (and was missing Slate). The dark-variant hex is the canonical stored swatch,
// matching the value the picker has always persisted.
const FOLDER_COLORS = ACCENT_THEMES.map((theme) => ({ value: theme.dark, name: theme.name }));

const CREATE_FOLDER_INPUT_LAYOUT = getCreateFolderInputLayout();

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface CreateFolderSheetProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (name: string, color?: string, parentId?: string) => void;
  /** When set, creates a subfolder inside this parent */
  parentFolderId?: string;
  /** Display name of parent folder (shown as context in header) */
  parentFolderName?: string;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function CreateFolderSheet({ visible, onClose, onSubmit, parentFolderId, parentFolderName }: CreateFolderSheetProps) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const adaptiveLayout = useAdaptiveLayout();
  const sheetFrameStyle = adaptiveFrameStyle(adaptiveLayout.sheetMaxWidth);
  const inputRef = useRef<TextInput>(null);
  const { reducedMotion } = useAccessibleAnimation();
  const sheetMotion = useSheetMotion({ visible, reducedMotion });
  const { slideOut, sheetMotionStyle } = sheetMotion;
  const dismissing = useRef(false);

  const [folderName, setFolderName] = useState('');
  const [selectedColor, setSelectedColor] = useState<string | undefined>(undefined);
  const [containerHeight, setContainerHeight] = useState(0);
  const [chromeHeight, setChromeHeight] = useState(0);

  const selectedColorName = FOLDER_COLORS.find(({ value }) => value === selectedColor)?.name;
  const isCreateEnabled = folderName.trim().length > 0;
  const sheetPaddingBottom = keyboardAdjustedSheetPaddingBottom(insets.bottom);
  const sheetMaxHeight = keyboardAdjustedSheetMaxHeight(
    containerHeight,
    adaptiveLayout.height,
  );
  const bodyMaxHeight = keyboardAdjustedSheetBodyMaxHeight({
    containerHeight,
    chromeHeight,
    paddingBottom: sheetPaddingBottom,
    fallbackHeight: adaptiveLayout.height,
  });

  const handleContainerLayout = useCallback((event: LayoutChangeEvent) => {
    const height = event.nativeEvent.layout.height;
    setContainerHeight((prev) => (prev === height ? prev : height));
  }, []);

  const handleChromeLayout = useCallback((event: LayoutChangeEvent) => {
    const height = event.nativeEvent.layout.height;
    setChromeHeight((prev) => (prev === height ? prev : height));
  }, []);

  // Spring in when sheet opens, reset state
  useEffect(() => {
    if (visible) {
      dismissing.current = false;
      setFolderName('');
      setSelectedColor(undefined);
      // A dismiss inside the first 350 ms must not raise the keyboard again.
      const focusTimer = setTimeout(() => {
        if (!dismissing.current) inputRef.current?.focus();
      }, 350);
      return () => clearTimeout(focusTimer);
    }
  }, [visible]);

  const dismissSheet = useCallback(() => {
    if (dismissing.current) return;
    dismissing.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    slideOut(onClose);
  }, [onClose, slideOut]);

  const panGesture = useSheetDrag(sheetMotion, dismissSheet);

  const handleCreate = useCallback(() => {
    if (!isCreateEnabled || dismissing.current) return;
    dismissing.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onSubmit(folderName.trim(), selectedColor, parentFolderId);
    slideOut(onClose);
  }, [folderName, selectedColor, parentFolderId, isCreateEnabled, onSubmit, onClose, slideOut]);

  const handleColorSelect = useCallback((color: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedColor((prev) => (prev === color ? undefined : color));
  }, []);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={dismissSheet}
    >
      <GestureHandlerRootView style={styles.modalContainer}>
        <SheetScrim motion={sheetMotion} />
        <KeyboardAvoidingView
          style={styles.modalContainer}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View
            style={[styles.modalContainer, { marginTop: insets.top }]}
            onLayout={handleContainerLayout}
          >
          {/* Transparent dismiss area (tap above sheet to close) */}
          <TouchableOpacity
            accessibilityLabel="Close without saving"
            accessibilityRole="button"
            style={styles.dismissArea}
            activeOpacity={PressOpacity.none}
            onPress={dismissSheet}
          />

          {/* Sheet — single unified surface, slides up from bottom */}
          <View
            pointerEvents="box-none"
            style={[adaptiveSafeGutterStyle(insets.left, insets.right), { width: '100%' }]}
          >
          <Animated.View
            accessibilityViewIsModal
            onAccessibilityEscape={dismissSheet}
            onLayout={sheetMotion.onSheetLayout}
            style={[
              styles.sheet, elevated('sheet', isDark),
              sheetMotionStyle,
              sheetFrameStyle,
              {
                backgroundColor: colors.backgroundElevated,
                paddingBottom: sheetPaddingBottom,
                maxHeight: sheetMaxHeight,
              },
            ]}
          >
            {/* Handle indicator — keep the pan gesture scoped away from TextInput so taps focus reliably. */}
            <View onLayout={handleChromeLayout}>
            <GestureDetector gesture={panGesture}>
              <SheetHandle />
            </GestureDetector>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              style={{ maxHeight: bodyMaxHeight }}
              contentContainerStyle={styles.content}
            >
              {/* Header */}
              <View style={styles.headerRow}>
                  <FolderSimplePlusIcon size={IconSize.xl} color={colors.accent} weight="light" />
                  <View style={{ flex: 1 }}>
                    <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
                      {parentFolderName ? 'New subfolder' : 'New folder'}
                    </Text>
                    {parentFolderName && (
                      <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.footnote, color: colors.textMuted, marginTop: Spacing['0.5'] }}>
                        Inside "{parentFolderName}"
                      </Text>
                    )}
                  </View>
                  <PressScale
                    activeOpacity={PressOpacity.default}
                    onPress={dismissSheet}
                    accessibilityRole="button"
                    accessibilityLabel="Close"
                    style={styles.closeButton}
                  >
                    <XIcon size={IconSize.lg} color={colors.textMuted} weight="light" />
                  </PressScale>
                </View>

                {/* Folder name input */}
                <Input
                  wrapperStyle={styles.nameField}
                  ref={inputRef}
                  testID="create-folder-name-input"
                  placeholder="Folder name"
                  value={folderName}
                  onChangeText={setFolderName}
                  onPressIn={() => inputRef.current?.focus()}
                  autoFocus
                  showSoftInputOnFocus
                  autoCapitalize="sentences"
                  autoCorrect={false}
                  returnKeyType="done"
                  onSubmitEditing={handleCreate}
                  maxLength={40}
                  accessibilityLabel={parentFolderName ? 'New subfolder name' : 'New folder name'}
                  accessibilityHint={`Enter a name, then tap ${parentFolderName ? 'Create subfolder' : 'Create folder'}`}
                  accessibilityValue={{ text: folderName }}
                />

                {/* Color selection */}
                <View style={styles.colorSection}>
                  <Text style={[styles.colorLabel, { color: colors.textMuted }]}>
                    {selectedColorName ? `Color: ${selectedColorName}` : 'Color (optional)'}
                  </Text>
                  <View style={styles.colorRow}>
                    {FOLDER_COLORS.map(({ value: color, name }) => {
                      const isSelected = selectedColor === color;
                      return (
                        <TouchableOpacity
                          key={color}
                          onPress={() => handleColorSelect(color)}
                          activeOpacity={PressOpacity.default}
                          style={styles.colorTarget}
                          accessibilityRole="button"
                          accessibilityLabel={`${name} folder color`}
                          accessibilityState={{ selected: isSelected }}
                        >
                          <View
                            style={[
                              styles.colorCircle,
                              {
                                backgroundColor: color,
                                borderColor: isSelected ? colors.text : 'transparent',
                                borderWidth: isSelected ? 2 : 0,
                                transform: [{ scale: isSelected ? 1.15 : 1 }],
                              },
                            ]}
                          >
                            {isSelected && (
                              <CheckIcon size={IconSize.sm} color={DarkColors.background} weight="bold" />
                            )}
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* Create button */}
                <Button
                  variant="primary"
                  size="lg"
                  label={parentFolderName ? 'Create subfolder' : 'Create folder'}
                  fullWidth
                  disabled={!isCreateEnabled}
                  onPress={handleCreate}
                  haptic={false}
                />
            </ScrollView>
            </Animated.View>
          </View>
          </View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  dismissArea: {
    ...StyleSheet.absoluteFill,
  },
  sheet: {
    borderTopLeftRadius: Radius['2xl'],
    borderTopRightRadius: Radius['2xl'],
  },
  content: {
    paddingHorizontal: Spacing['6'],
    paddingTop: Spacing['2'],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['2.5'],
    marginBottom: Spacing['3'],
  },
  title: {
    ...Typography.sheetTitle,
    flexShrink: 1,
  },
  // The icon lines up with the edge of the content below it.
  closeButton: {
    width: Spacing[11],
    height: Spacing[11],
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -Spacing['3'],
  },
  nameField: { marginBottom: Spacing[4] },
  colorSection: {
    marginBottom: Spacing['5'],
  },
  colorLabel: {
    ...Typography.cardMeta,
    marginBottom: Spacing['2.5'],
  },
  // Each swatch sits in a 44 pt target; the row pulls back so the first one
  // still lines up with the name field.
  colorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginLeft: -Spacing[2],
    marginVertical: -Spacing[2],
  },
  colorTarget: {
    width: Spacing[11],
    height: Spacing[11],
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorCircle: {
    width: 28,
    height: 28,
    borderRadius: Radius.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
