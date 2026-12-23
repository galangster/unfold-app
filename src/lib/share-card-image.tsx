import {
  BlendColor,
  Fill,
  Group,
  Image,
  Paragraph,
  Rect,
  Skia,
  TextAlign,
  type SkImage,
  type SkTypefaceFontProvider,
} from '@shopify/react-native-skia';
import { SHARE_CARD, placeShareCard, verseType, type VerseType } from '@/lib/share-card-layout';

export const SHARE_CARD_FONTS = { verse: 'PP Editorial New', label: 'Inter' } as const;

export interface ShareCardInk {
  background: string;
  text: string;
  subtle: string;
  mark: string;
  divider: string;
}

/** The picture itself, drawn from the same measurements as the preview. */
export function buildShareCard({ text, reference, translation, ink, fonts, mark }: {
  text: string;
  reference: string;
  translation: string;
  ink: ShareCardInk;
  fonts: SkTypefaceFontProvider;
  mark: SkImage | null;
}) {
  const inner = SHARE_CARD.width - SHARE_CARD.insetX * 2;
  const paragraph = (value: string, family: string, color: string, type: VerseType, weight = 400) => {
    const built = Skia.ParagraphBuilder.Make({ textAlign: TextAlign.Left }, fonts)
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
    built.layout(inner);
    return built;
  };

  const verse = paragraph(text, SHARE_CARD_FONTS.verse, ink.text, verseType(text.length));
  const at = placeShareCard({
    verseHeight: verse.getHeight(),
    hasReference: reference.length > 0,
    hasTranslation: translation.length > 0,
  });
  const x = SHARE_CARD.insetX;

  return (
    <Group>
      <Fill color={ink.background} />
      <Paragraph paragraph={verse} x={x} y={at.verseY} width={inner} />
      {reference || translation ? (
        <Rect x={x} y={at.dividerY} width={SHARE_CARD.dividerWidth} height={SHARE_CARD.dividerHeight} color={ink.divider} />
      ) : null}
      {reference ? (
        <Paragraph
          paragraph={paragraph(reference, SHARE_CARD_FONTS.label, ink.subtle, SHARE_CARD.reference, 500)}
          x={x}
          y={at.referenceY}
          width={inner}
        />
      ) : null}
      {translation ? (
        <Paragraph
          paragraph={paragraph(translation, SHARE_CARD_FONTS.label, ink.subtle, SHARE_CARD.translation)}
          x={x}
          y={at.translationY}
          width={inner}
        />
      ) : null}
      {mark ? (
        <Image image={mark} x={x} y={at.markY} width={SHARE_CARD.mark.width} height={SHARE_CARD.mark.height} fit="contain">
          <BlendColor color={ink.mark} mode="srcIn" />
        </Image>
      ) : null}
    </Group>
  );
}
