import { useMemo } from 'react';
import { AppText as Text } from '@/components/ui/AppText';
import { alpha } from '@/components/ui/utils/alpha';
import { Tint } from '@/constants/tint';
import { useTheme } from '@/lib/theme';
import { litParts, wordsAround } from '@/lib/word-search';

/**
 * Words with what was searched for lit. It goes inside a Text, which sets the
 * type. `around` starts long words near the first match, so a cut-off Text shows it.
 */
export function LitWords({ text, query, around = false }: { text: string; query: string; around?: boolean }) {
  const { colors } = useTheme();
  const parts = useMemo(() => litParts((around ? wordsAround(text, query) : null) ?? text, query), [text, query, around]);
  return parts.map((part, index) => (part.lit ? (
    <Text key={index} style={{ color: colors.text, backgroundColor: alpha(colors.accent, Tint.wash) }}>{part.text}</Text>
  ) : part.text));
}
