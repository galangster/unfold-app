import { Arrive } from '@/lib/arrive';
import { useAmbientPlayerScrollPadding } from '@/lib/ambient-sound-chrome';
import { useState, useCallback } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { WritingField } from '@/components/ui/WritingField';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { adaptiveFrameStyle, adaptivePanesFrameStyle, resolveAdaptivePanes } from '@/lib/adaptive-layout';
import { GesturePressFade } from '@/components/ui/GesturePressFade';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { useReducedMotion, useSharedValue, useAnimatedScrollHandler, useAnimatedStyle } from 'react-native-reanimated';
import {
  BookOpenIcon,
  BookmarkSimpleIcon,
  CaretLeftIcon,
  ClockCounterClockwiseIcon,
  HeartIcon,
  StarIcon,
} from '@/components/icons';
import { Tracking } from '@/constants/fonts';
import { Type } from '@/constants/typography';
import { useTheme } from '@/lib/theme';
import { useUnfoldStore } from '@/lib/store';
import { yourSky, yourSkyLabel } from '@/lib/your-sky';
import { PageLight } from '@/components/light/PageLight';
import { WayBackRow } from '@/components/WayBackRow';
import { PremiumDoor } from '@/components/settings/PremiumDoor';
import { SettingsRow } from '@/components/settings/SettingsRow';
import { getSettingsCardStyle } from '@/components/settings/SettingsSectionHeader';
import { SettingsDoors } from '@/components/settings/SettingsDoors';
import { recapOffer } from '@/lib/recap-stats';
import { StreakDisplay } from '@/components/StreakDisplay';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { Spacing, IconSize, IconWeight, Size, Stroke, Page, Layer } from '@/constants/spacing';
import { FROM_TO_ROUTE } from '@/hooks/useCrossTabBack';
import { useSavedHighlights } from '@/hooks/useSavedHighlights';
import { libraryCountLabel } from '@/lib/saved-items';
import {
  ProfileSettingsSections,
  useSettingsSectionScroll,
} from '@/components/settings/ProfileSettingsSections';
import { Touch } from '@/lib/haptics';

interface MenuItem {
  icon: typeof BookOpenIcon;
  label: string;
  subtitle?: string;
  route: string;
}

/** The light stands behind the picture and the name. */
const LIGHT_AT = { x: 0.5, y: 0.12 };

export default function YouScreen() {
  const { fontScale } = useWindowDimensions();
  const adaptiveLayout = useAdaptiveLayout();
  // Two pages that meet on the window midline, where a folding display bends.
  const youPanes = resolveAdaptivePanes(adaptiveLayout);
  const youFrameStyle = youPanes
    ? {
        ...adaptivePanesFrameStyle(youPanes),
        flexDirection: 'row' as const,
        alignItems: 'flex-start' as const,
        gap: youPanes.gutter,
      }
    : adaptiveFrameStyle(adaptiveLayout.clusterMaxWidth);
  const youProfileColumnStyle = youPanes ? { width: youPanes.first } : undefined;
  // Beside the profile, the settings start level with it.
  const youRowsColumnStyle = youPanes ? { width: youPanes.second, paddingTop: Spacing['4'] } : undefined;
  const [profileHeight, setProfileHeight] = useState(0);
  const profileScrollY = useSharedValue(0);
  const handleProfileScroll = useAnimatedScrollHandler({
    onScroll: (event) => { profileScrollY.value = event.contentOffset.y; },
  });
  const canKeepProfileVisible = youPanes !== null && profileHeight > 0 &&
    profileHeight <= adaptiveLayout.availableHeight - 100;
  const profileStickyStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: canKeepProfileVisible ? Math.max(0, profileScrollY.value) : 0 }],
  }));
  const router = useRouter();
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const { section, from } = useLocalSearchParams<{ section?: string; from?: string }>();
  /** You has no tab of its own to press, so it leads back to the tab it was opened from. */
  const leaveYou = () => {
    Touch.tap();
    router.navigate((from && from !== 'you' && FROM_TO_ROUTE[from]) || FROM_TO_ROUTE.home);
  };
  const [settingsWrapperY, setSettingsWrapperY] = useState(0);
  const { scrollViewRef, handleScrollLayout, handleSectionLayout } = useSettingsSectionScroll(
    section,
    settingsWrapperY,
  );
  const user = useUnfoldStore((s) => s.user);
  const updateUser = useUnfoldStore((s) => s.updateUser);
  const paddingBottom = useAmbientPlayerScrollPadding(100);
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const commitNameEdit = useCallback(() => {
    const trimmed = nameDraft.trim();
    if (trimmed.length > 0 && trimmed !== user?.name) {
      updateUser({ name: trimmed });
    }
    setIsEditingName(false);
  }, [nameDraft, user?.name, updateUser]);
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const currentDevotionalId = useUnfoldStore((s) => s.currentDevotionalId);
  const daysRead = devotionals.reduce((sum, devotional) => sum + devotional.days.filter((day) => day.isRead).length, 0);
  const bookmarks = useUnfoldStore((s) => s.bookmarks);
  const saved = useSavedHighlights();

  const menuItems: MenuItem[] = [
    {
      icon: BookOpenIcon,
      label: 'Your library',
      subtitle: devotionals.length === 0
        ? 'Every series you start stays here'
        : `${devotionals.length} ${devotionals.length === 1 ? 'devotional' : 'devotionals'}${daysRead > 0 ? ` · ${daysRead} ${daysRead === 1 ? 'day' : 'days'} read` : ''}`,
      route: '/(tabs)/(you)/past-devotionals',
    },
    {
      icon: BookmarkSimpleIcon,
      label: 'Saved',
      subtitle: libraryCountLabel(saved.count.all + bookmarks.length),
      route: '/(tabs)/(you)/my-content',
    },
    {
      icon: HeartIcon,
      label: 'How are you?',
      subtitle: 'Pick a word and read a passage for it',
      route: '/feelings',
    },
  ];

  // Nothing to look up at before the first star.
  const sky = yourSkyLabel(yourSky(devotionals, currentDevotionalId));
  if (sky) menuItems.splice(1, 0, { icon: StarIcon, label: 'Your sky', subtitle: sky, route: '/(tabs)/(you)/your-sky' });

  const storySoFar = recapOffer(devotionals);
  if (storySoFar) {
    menuItems.push({ icon: ClockCounterClockwiseIcon, label: 'Your story', subtitle: storySoFar, route: '/unfolded' });
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} testID="you-screen">
      <PageLight at={LIGHT_AT} rises />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        <Animated.ScrollView
          key={fontScale}
          ref={scrollViewRef}
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          onLayout={handleScrollLayout}
          onScroll={handleProfileScroll}
          scrollEventThrottle={16}
          contentContainerStyle={{ paddingBottom }}
          showsVerticalScrollIndicator={false}
        >
          <View style={youFrameStyle}>
          <Animated.View
            style={[youProfileColumnStyle, profileStickyStyle]}
            onLayout={(event) => setProfileHeight(event.nativeEvent.layout.height)}
          >
          <Animated.View
            entering={reducedMotion ? undefined : Arrive.soft()}
            style={{
              paddingHorizontal: Page.gutter,
              paddingTop: Spacing['4'],
              paddingBottom: Spacing['8'],
              alignItems: 'center',
            }}
          >
            <View style={{ position: 'absolute', zIndex: Layer.above, top: Spacing['2'], left: Spacing['3'] }}>
              <GesturePressFade
                onPress={leaveYou}
                accessibilityRole="button"
                accessibilityLabel="Go back"
                style={{ width: Size.touch, height: Size.touch, alignItems: 'center', justifyContent: 'center' }}
              >
                <CaretLeftIcon size={IconSize['2xl']} color={colors.text} weight={IconWeight.base} />
              </GesturePressFade>
            </View>
            <ProfileAvatar size={64} editable />
            {isEditingName ? (
              <WritingField
                value={nameDraft}
                onChangeText={setNameDraft}
                onBlur={commitNameEdit}
                onSubmitEditing={commitNameEdit}
                autoFocus
                selectTextOnFocus
                maxLength={40}
                returnKeyType="done"
                placeholder="Your name"
                style={{
                  ...Type.line.title['2xl'],
                  color: colors.text,
                  letterSpacing: Tracking.snug,
                  marginTop: Spacing['2.5'],
                  textAlign: 'center',
                  minWidth: 120,
                  minHeight: Size.touch,
                  paddingHorizontal: Spacing[3],
                  paddingVertical: Spacing[1],
                  borderBottomWidth: Stroke.line,
                  borderBottomColor: colors.accent,
                }}
              />
            ) : (
              <GesturePressFade
                onPress={() => {
                  setNameDraft(user?.name ?? '');
                  setIsEditingName(true);
                  Touch.select();
                }}
                accessibilityRole="button"
                accessibilityLabel="Edit your name"
                accessibilityHint="Tap to change your display name"
                style={{
                  minWidth: 120,
                  minHeight: Size.touch,
                  marginTop: Spacing['2.5'],
                  paddingHorizontal: Spacing[3],
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text
                  accessibilityRole="header"
                  style={{
                    ...Type.line.title['2xl'],
                    color: colors.text,
                    letterSpacing: Tracking.snug,
                    textAlign: 'center',
                  }}
                >
                  {user?.name ?? 'Add your name'}
                </Text>
              </GesturePressFade>
            )}
            {/* The name's own touch area already leaves a small gap, so the pill stays with it. */}
            <View>
              <StreakDisplay compact />
            </View>
          </Animated.View>

          <WayBackRow style={{ marginHorizontal: Page.gutter, marginBottom: Spacing['6'] }} />
          <PremiumDoor />

          <View style={{ paddingHorizontal: Page.gutter }}>
            <View style={getSettingsCardStyle(colors)}>
              {menuItems.map((item, index) => (
                <SettingsRow
                  key={item.label}
                  icon={item.icon}
                  label={item.label}
                  detail={item.subtitle}
                  last={index === menuItems.length - 1}
                  onPress={() => {
                    Touch.tap();
                    router.push(item.route as never);
                  }}
                />
              ))}
            </View>
          </View>
          </Animated.View>

          <View
            style={youRowsColumnStyle}
            onLayout={(event) => {
              const nextY = event.nativeEvent.layout.y;
              setSettingsWrapperY((prev) => (prev === nextY ? prev : nextY));
            }}
          >
          {youPanes ? <ProfileSettingsSections onSectionLayout={handleSectionLayout} /> : <SettingsDoors />}
          </View>
          </View>
        </Animated.ScrollView>
      </SafeAreaView>
    </View>
  );
}
