import { View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { FontFamily, FontSize } from '@/constants/fonts';
import { Spacing, } from '@/constants/spacing';
import type { ColorTheme } from '@/constants/colors';
import { Chip } from '@/components/ui/Chip';

interface PillOption {
  value: string;
  label: string;
}

interface MultiSelectPillsProps {
  options: PillOption[];
  selected: string[];
  onToggle: (value: string) => void;
  maxCount?: number;
  colors: ColorTheme;
  isDark: boolean;
}

function Pill({ option, isSelected, onPress, disabled, colors, isDark }: {
  option: PillOption;
  isSelected: boolean;
  onPress: () => void;
  disabled: boolean;
  colors: ColorTheme;
  isDark: boolean;
}) {
  const isDisabled = disabled && !isSelected;

  return (
    <Chip
      variant="answer"
      size="touch"
      label={option.label}
      selected={isSelected}
      disabled={isDisabled}
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: isSelected, selected: isSelected, disabled: isDisabled }}
    />
  );
}

export function MultiSelectPills({ options, selected, onToggle, maxCount, colors, isDark }: MultiSelectPillsProps) {
  const atMax = maxCount ? selected.length >= maxCount : false;

  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing['2'] }}>
        {options.map((option) => (
          <Pill
            key={option.value}
            option={option}
            isSelected={selected.includes(option.value)}
            onPress={() => onToggle(option.value)}
            disabled={atMax}
            colors={colors}
            isDark={isDark}
          />
        ))}
      </View>
      {maxCount && (
        <Text style={{
          fontFamily: FontFamily.ui,
          fontSize: FontSize.xs,
          color: colors.textMuted,
          marginTop: Spacing['3'],
        }}>
          {selected.length} of {maxCount} selected
        </Text>
      )}
    </View>
  );
}
