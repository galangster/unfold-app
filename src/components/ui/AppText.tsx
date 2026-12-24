import { type ComponentPropsWithRef, createContext, useContext, useRef, useState } from 'react';
import { StyleSheet, Text, type TextProps, unstable_TextAncestorContext } from 'react-native';
import { FontFamily } from '@/constants/fonts';
import { TextCap } from '@/constants/typography';
import { preventOrphan } from '@/lib/cn';

type Props = ComponentPropsWithRef<typeof Text>;
// Preserve the native instance type for focus and accessibility refs.
export type AppText = Text;

export const nativeBreaks = { lineBreakStrategyIOS: 'push-out', textBreakStrategy: 'highQuality' } as const;
export type WrapProps = Pick<TextProps, 'children' | 'selectable' | 'numberOfLines' | 'onTextLayout' | 'onLayout'>;

/** Let native layout choose first. Retry only the paragraphs with a lone last word. */
export function useLineBreaks({ children, selectable, numberOfLines, onTextLayout, onLayout }: WrapProps): WrapProps {
  const width = useRef<number | undefined>(undefined);
  const [trial, setTrial] = useState<{ source: string; copy: string; height: number }>();
  const plain = typeof children === 'string' ? children :
    Array.isArray(children) && children.every(part => typeof part === 'string' || typeof part === 'number')
      ? children.join('') : undefined;
  if (!plain || selectable || numberOfLines || onTextLayout || !/\S+ +\S+ +\S+/.test(plain)) return {};

  const current = trial?.source === plain ? trial : undefined;
  return {
    children: current?.copy ?? children,
    onLayout(event) {
      const next = event.nativeEvent.layout.width;
      if (current && width.current !== undefined && next !== width.current) setTrial(undefined);
      width.current = next;
      onLayout?.(event);
    },
    onTextLayout({ nativeEvent: { lines } }) {
      if (!lines.length) return;
      const height = lines[0].height;
      if (current) {
        if (current.height !== height) {
          setTrial(undefined);
          return;
        }
        // Release only the pairs that split. Never retry a failed pair in this layout.
        const original = plain.split('\n');
        const copy = current.copy.split('\n').map((part, i) => {
          if (part === original[i]) return part;
          const pair = part.trimEnd().match(/\S+\u00a0\S+$/)?.[0];
          return pair && lines.some(line => line.text.includes(pair)) ? part : original[i];
        }).join('\n');
        if (copy !== current.copy) setTrial({ ...current, copy });
        return;
      }
      let paragraph = 0;
      const parts = plain.split('\n');
      lines.forEach(({ text }, i) => {
        const end = text.endsWith('\n');
        if ((end || i === lines.length - 1) && i && !lines[i - 1].text.endsWith('\n') &&
          /^\s*\S+\s*$/.test(text) && parts[paragraph]) {
          parts[paragraph] = preventOrphan(parts[paragraph]);
        }
        if (end) paragraph++;
      });
      const copy = parts.join('\n');
      if (copy !== plain) setTrial({ source: plain, copy, height });
    },
  };
}

/** True inside another Text. The web build has no such context. */
const InsideText = unstable_TextAncestorContext ?? createContext(false);

/**
 * Inter unless the style says otherwise, so no text falls back to the phone's
 * own face. Text inside other text keeps its parent's.
 */
export function useAppFace(style: TextProps['style']): TextProps['style'] {
  const nested = useContext(InsideText);
  return nested || StyleSheet.flatten(style)?.fontFamily ? style : [{ fontFamily: FontFamily.ui }, style];
}

/** Text grows with the reader's setting up to `TextCap.app`, or as far as it is told. Text inside other text follows its parent. */
export function useAppCap(given: TextProps['maxFontSizeMultiplier']): TextProps['maxFontSizeMultiplier'] {
  const inside = useContext(InsideText);
  return given ?? (inside ? undefined : TextCap.app);
}

export function AppText(props: Props) {
  return <Text {...nativeBreaks} {...props} maxFontSizeMultiplier={useAppCap(props.maxFontSizeMultiplier)} {...useLineBreaks(props)} style={useAppFace(props.style)} />;
}
