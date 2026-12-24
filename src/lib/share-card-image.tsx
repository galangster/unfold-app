import {
  BlendColor,
  Fill,
  Group,
  Image,
  LinearGradient,
  Paragraph,
  RadialGradient,
  Rect,
  Skia,
  TextAlign,
  vec,
  type SkImage,
  type SkTypefaceFontProvider,
} from '@shopify/react-native-skia';
import { alpha } from '@/components/ui/utils/alpha';
import { SKY_FALLOFF, SHARE_CARD, lightLayers, placeShareCard, referenceType, verseType, type CardLight, type VerseType } from '@/lib/share-card-layout';

export const SHARE_CARD_FONTS = { verse: 'PP Editorial New', label: 'Inter' } as const;

export interface ShareCardInk {
  background: string;
  text: string;
  subtle: string;
  mark: string;
  rule: string;
}

const clear = (color: string) => alpha(color, 0);

/** The color of the card and the light falling on it, down to where the verse begins. */
export function ShareCardBackground({ color, light, verseY }: { color: string; light: CardLight; verseY: number }) {
  return (
    <Group>
      <Fill color={color} />
      {lightLayers(light, verseY).map((layer) => (
        <Fill key={layer.radius} dither>
          <RadialGradient
            c={vec(layer.x, layer.y)}
            r={layer.radius}
            colors={SKY_FALLOFF.map(({ share }) => alpha(layer.color, share * layer.strength))}
            positions={SKY_FALLOFF.map(({ at }) => at)}
            origin={vec(layer.x, layer.y)}
            transform={[{ scaleY: light.rise }]}
          />
        </Fill>
      ))}
    </Group>
  );
}

/** The picture itself. The preview and the image are both this, at two sizes. */
export function buildShareCard({ text, reference, translation, ink, light, fonts, mark }: {
  text: string;
  reference: string;
  translation: string;
  ink: ShareCardInk;
  light: CardLight;
  fonts: SkTypefaceFontProvider;
  mark: SkImage | null;
}) {
  const inner = SHARE_CARD.width - SHARE_CARD.insetX * 2;
  const captionWidth = inner - SHARE_CARD.mark.width - SHARE_CARD.rule.gapBelow;
  const paragraph = (value: string, family: string, color: string, type: VerseType, width: number, weight = 400, lines?: number) => {
    const built = Skia.ParagraphBuilder.Make({ textAlign: TextAlign.Left, ...(lines ? { maxLines: lines, ellipsis: '…' } : null) }, fonts)
      .pushStyle({
        color: Skia.Color(color),
        fontFamilies: [family],
        fontSize: type.size,
        fontStyle: { weight },
        heightMultiplier: type.line / type.size,
        halfLeading: true,
      })
      .addText(value)
      .build();
    built.layout(width);
    return built;
  };

  const verse = paragraph(text, SHARE_CARD_FONTS.verse, ink.text, verseType(text.length), inner);
  const at = placeShareCard({
    verseHeight: verse.getHeight(),
    hasReference: reference.length > 0,
    hasTranslation: translation.length > 0,
  });
  const x = SHARE_CARD.insetX;

  return (
    <Group>
      <ShareCardBackground color={ink.background} light={light} verseY={at.verseY} />
      <Paragraph paragraph={verse} x={x} y={at.verseY} width={inner} />
      <Rect x={x} y={at.ruleY} width={inner} height={SHARE_CARD.rule.height}>
        <LinearGradient start={vec(x, 0)} end={vec(x + inner, 0)} colors={[ink.rule, clear(ink.rule)]} />
      </Rect>
      {reference ? (
        <Paragraph
          paragraph={paragraph(reference, SHARE_CARD_FONTS.label, ink.text, referenceType(reference.length), captionWidth, 500, 1)}
          x={x}
          y={at.referenceY}
          width={captionWidth}
        />
      ) : null}
      {translation ? (
        <Paragraph
          paragraph={paragraph(translation, SHARE_CARD_FONTS.label, ink.subtle, SHARE_CARD.translation, captionWidth)}
          x={x}
          y={at.translationY}
          width={captionWidth}
        />
      ) : null}
      {mark ? (
        <Image image={mark} x={at.markX} y={at.markY} width={SHARE_CARD.mark.width} height={SHARE_CARD.mark.height} fit="contain">
          <BlendColor color={ink.mark} mode="srcIn" />
        </Image>
      ) : null}
    </Group>
  );
}
