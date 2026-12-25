import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { showDialog } from '@/lib/dialog';
import { View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { GesturePressFade } from '@/components/ui/GesturePressFade';
import { CaretDownIcon, PencilSimpleIcon } from '@/components/icons';
import { Spacing, IconSize, IconWeight, Stroke } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import { useUnfoldStore } from '@/lib/store';
import { clearPersonalContextEdit, usePersonalContextEdit } from '@/lib/personal-context-edit';
import { syncUserProfileToBackend } from '@/lib/user-profile-sync';
import {
  PERSONAL_CONTEXT_FUTURE_DAYS_COPY,
  PERSONAL_CONTEXT_MAX_LENGTH,
  createPersonalContextDraft,
  personalContextDraftHasChanges,
  savePersonalContextDraft,
  type PersonalContextDraft,
} from '@/lib/support-clarity';
import { SettingsIcon } from './SettingsRow';
import { SETTINGS_TITLES } from './settings-sections';
import { SettingsSectionHeader, getSettingsCardStyle } from './SettingsSectionHeader';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Touch } from '@/lib/haptics';
import { Type } from '@/constants/typography';

function previewAboutMe(aboutMe: string): string {
  const trimmed = aboutMe.trim();
  if (!trimmed) return 'Tell Unfold where you are now';
  return trimmed.length > 90 ? `${trimmed.slice(0, 87).trimEnd()}…` : trimmed;
}

/** `children` are further rows for the same card. */
export function PersonalContextSection({ children }: { children?: ReactNode }) {
  const { colors } = useTheme();
  const user = useUnfoldStore((s) => s.user);
  const updateUser = useUnfoldStore((s) => s.updateUser);

  const original = useMemo(
    () => createPersonalContextDraft(user),
    [user],
  );
  // Kept outside this section, so leaving it never drops what was typed.
  const typed = usePersonalContextEdit((s) => s.typed);
  const expanded = typed !== null;
  const draft: PersonalContextDraft = useMemo(() => ({ ...original, ...typed }), [original, typed]);
  const [isSaving, setIsSaving] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const openEditor = useCallback(() => {
    if (isSaving) return;
    Touch.tap();
    setSyncNotice(null);
    usePersonalContextEdit.setState({ typed: {} });
  }, [isSaving]);

  const handleSave = useCallback(async () => {
    if (!user || isSaving) return;
    Touch.tap();
    setIsSaving(true);
    const result = await savePersonalContextDraft({
      draft,
      currentUser: user,
      sync: (nextUser) => syncUserProfileToBackend(nextUser),
      updateUser,
    });
    setIsSaving(false);
    // Words typed on another page while this was saving stay open there.
    if (usePersonalContextEdit.getState().typed === typed) clearPersonalContextEdit();
    setSyncNotice(result.status === 'pending-sync' ? result.message : null);
  }, [draft, isSaving, typed, updateUser, user]);

  const dirty = personalContextDraftHasChanges(draft, original);

  // Nothing here saves until Save, so closing with changes asks first. The row
  // at the top closes the editor too, and one stray tap there used to drop it all.
  const handleCancel = useCallback(() => {
    if (isSaving) return;
    Touch.tap();
    if (!dirty) {
      clearPersonalContextEdit();
      return;
    }
    showDialog('Save your changes?', undefined, [
      { text: 'Save', onPress: () => { void handleSave(); } },
      { text: 'Discard', style: 'destructive', onPress: clearPersonalContextEdit },
      { text: 'Keep editing', style: 'cancel' },
    ]);
  }, [dirty, handleSave, isSaving]);

  return (
    <>
      <SettingsSectionHeader label={SETTINGS_TITLES.readings} />

      <Text
        style={{
          ...Type.read.text.xs,
          color: colors.textMuted,
          marginBottom: Spacing['3'],
        }}
      >
        {PERSONAL_CONTEXT_FUTURE_DAYS_COPY}
      </Text>

      <View style={getSettingsCardStyle(colors)}>
        <GesturePressFade
          onPress={() => {
            if (isSaving) return;
            if (expanded) {
              handleCancel();
              return;
            }
            openEditor();
          }}
          disabled={isSaving}
          accessibilityRole="button"
          accessibilityLabel="What you shared"
          accessibilityHint="Opens the words you shared during setup so you can add another focus"
          accessibilityState={{ expanded, disabled: isSaving }}
          testID="personal-context-toggle"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            padding: Spacing['4'],
            borderBottomWidth: expanded || children ? Stroke.line : 0,
            borderBottomColor: colors.border,
          }}
        >
          <SettingsIcon icon={PencilSimpleIcon} />
          <View style={{ marginLeft: Spacing['3.5'], flex: 1, minWidth: 0 }}>
            <Text
              style={{
                ...Type.block.text.subhead,
                color: colors.text,
                flexShrink: 1,
              }}
            >
              What you shared
            </Text>
            <Text
              style={{
                ...Type.read.text.xs,
                color: colors.textMuted,
                marginTop: Spacing['0.5'],
                flexShrink: 1,
              }}
            >
              {previewAboutMe(user?.aboutMe ?? '')}
            </Text>
            {syncNotice ? (
              <Text
                testID="personal-context-pending-sync"
                style={{
                  ...Type.read.text.xs,
                  color: colors.textMuted,
                  marginTop: Spacing['1'],
                  flexShrink: 1,
                }}
              >
                {syncNotice}
              </Text>
            ) : null}
          </View>
          <CaretDownIcon
            size={IconSize.md}
            color={colors.textMuted}
            weight={IconWeight.base}
            style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }}
          />
        </GesturePressFade>

        {expanded ? (
          <View style={{ padding: Spacing['4'], gap: Spacing['4'], borderBottomWidth: children ? Stroke.line : 0, borderBottomColor: colors.border }}>
            <Input
              value={draft.aboutMe}
              editable={!isSaving}
              onChangeText={(aboutMe) => {
                if (isSaving) return;
                usePersonalContextEdit.setState({ typed: { aboutMe } });
              }}
              placeholder="Add another focus, or a word about where you are now."
              maxLength={PERSONAL_CONTEXT_MAX_LENGTH}
              multiline
              testID="personal-context-about-me"
              accessibilityLabel="What you shared"
              accessibilityState={{ disabled: isSaving }}
              containerStyle={{ minHeight: 140 }}
            />

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing['3'] }}>
              <Button
                variant="secondary"
                size="md"
                haptic={false}
                label="Cancel"
                onPress={handleCancel}
                disabled={isSaving}
                testID="personal-context-cancel"
              />
              <Button
                size="md"
                haptic={false}
                label="Save"
                loading={isSaving}
                loadingLabel="Saving…"
                disabled={!dirty}
                onPress={() => handleSave()}
                testID="personal-context-save"
              />
            </View>
          </View>
        ) : null}
        {children}
      </View>
    </>
  );
}
