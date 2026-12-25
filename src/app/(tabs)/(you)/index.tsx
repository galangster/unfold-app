import { Arrive } from '@/lib/arrive';
import { useAmbientPlayerScrollPadding } from '@/lib/ambient-sound-chrome';
import { useState, useCallback } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { WritingField } from '@/components/ui/WritingField';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { adaptiveFrameStyle, resolveAdaptivePanes } from '@/lib/adaptive-layout';
import { FacingPanes } from '@/components/ui/FacingPanes';
import { GesturePressFade } from '@/components/ui/GesturePressFade';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { CaretLeftIcon, HeartIcon } from '@/components/icons';
import { Tracking } from '@/constants/fonts';
import { Type } from '@/constants/typography';
import { useTheme } from '@/lib/theme';
import { useUnfoldStore } from '@/lib/store';
import { PageLight } from '@/components/light/PageLight';
import { PremiumDoor } from '@/components/settings/PremiumDoor';
import { SettingsRow } from '@/components/settings/SettingsRow';
import { getSettingsCardStyle } from '@/components/settings/SettingsSectionHeader';
import { YouShelf } from '@/components/settings/YouShelf';
import { SettingsDoors } from '@/components/settings/SettingsDoors';
import { StreakDisplay } from '@/components/StreakDisplay';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { Spacing, IconSize, IconWeight, Size, Stroke, Page } from '@/constants/spacing';
import { FROM_TO_ROUTE } from '@/hooks/useCrossTabBack';
import { SettingsGroupPage, useOpenSettingsGroup } from '@/components/settings/SettingsGroupPage';
import { Touch } from '@/lib/haptics';

/** The light stands behind the picture and the name. */
const LIGHT_AT = { x: 0.2, y: 0.1 };

export default function YouScreen() {
  const { fontScale } = useWindowDimensions();
  const adaptiveLayout = useAdaptiveLayout();
  // Two pages that meet on the window midline, where a folding display bends.
  const youPanes = resolveAdaptivePanes(adaptiveLayout);
  const router = useRouter();
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const { from } = useLocalSearchParams<{ from?: string }>();
  /** Opened from the name at the top of a page, it leads back there. From the lamp it is a place like the others. */
  const cameFrom = from && from !== 'you' ? FROM_TO_ROUTE[from] : undefined;
  const { shown, show } = useOpenSettingsGroup();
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

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} testID="you-screen">
      <PageLight at={LIGHT_AT} rises />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        <FacingPanes
          panes={youPanes}
          second={youPanes ? <SettingsGroupPage key={`${shown}-${fontScale}`} section={shown} /> : null}
          first={(
            <ScrollView
              key={fontScale}
              automaticallyAdjustKeyboardInsets
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="interactive"
              contentContainerStyle={{ paddingBottom }}
              showsVerticalScrollIndicator={false}
            >
              <View style={youPanes ? undefined : adaptiveFrameStyle(adaptiveLayout.clusterMaxWidth)}>
              <Animated.View entering={reducedMotion ? undefined : Arrive.soft()} style={[styles.profile, cameFrom && styles.profileWithBack]}>
                {cameFrom ? (
                  <GesturePressFade
                    onPress={() => {
                      Touch.tap();
                      router.navigate(cameFrom);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                    style={{ width: Size.touch, height: Size.touch, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <CaretLeftIcon size={IconSize['2xl']} color={colors.text} weight={IconWeight.base} />
                  </GesturePressFade>
                ) : null}
                <ProfileAvatar size={64} editable />
                <View style={styles.who}>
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
                      minWidth: 120,
                      minHeight: Size.touch,
                      paddingHorizontal: 0,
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
                      alignItems: 'flex-start',
                      justifyContent: 'center',
                    }}
                  >
                    <Text
                      accessibilityRole="header"
                      style={{
                        ...Type.line.title['2xl'],
                        color: colors.text,
                        letterSpacing: Tracking.snug,
                      }}
                    >
                      {user?.name?.trim() || 'Add your name'}
                    </Text>
                  </GesturePressFade>
                )}
                {/* The name's own touch area already leaves a small gap, so the pill stays with it. */}
                <View>
                  <StreakDisplay compact />
                </View>
                </View>
              </Animated.View>

              <PremiumDoor />
              <YouShelf />
              <View style={styles.feeling}>
                <View style={[getSettingsCardStyle(colors), styles.card]}>
                  <SettingsRow
                    inline
                    icon={HeartIcon}
                    label="How are you?"
                    detail="Find a verse"
                    last
                    onPress={() => {
                      Touch.tap();
                      router.push('/feelings');
                    }}
                  />
                </View>
              </View>
              <SettingsDoors beside={youPanes ? { shown, onShow: show } : undefined} />
              </View>
            </ScrollView>
          )}
        />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: Spacing['4'], paddingHorizontal: Page.gutter, paddingTop: Spacing['4'], paddingBottom: Spacing['6'] },
  // The arrow's own touch area already leaves a gap on both sides.
  profileWithBack: { gap: Spacing['3'], paddingLeft: Spacing['2'] },
  who: { flex: 1, alignItems: 'flex-start' },
  feeling: { paddingHorizontal: Page.gutter },
  card: { overflow: 'hidden' },
});
