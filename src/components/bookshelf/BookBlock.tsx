import Svg, { Path } from "react-native-svg";
import type { projectBook } from "@/lib/series-book-geometry";
import { BOOK_SHADOW } from '@/constants/palettes';
import type { SeriesCover } from "@/lib/series-cover";

interface Props {
  width: number;
  height: number;
  cover: SeriesCover;
  point: ReturnType<typeof projectBook>["point"];
}

const SECTIONS = [0.22, 0.26, 0.36, 0.47, 0.51, 0.64, 0.73, 0.78, 0.84];

/** Two cloth boards enclose a recessed stack. Paths share the same projected corners. */
export function BookBlock({ width, height, point: p, cover }: Props) {
  const corner = (z: number, inset = 0) =>
    `M${p(1 - inset, inset, z)} L${p(1 - inset, 1 - inset, z)} L${p(0.025, 1 - inset, z)}`;
  const block = (start: number, end: number, inset = 0) =>
    `${corner(start, inset)} L${p(0.025, 1 - inset, end)} L${p(1 - inset, 1 - inset, end)} L${p(1 - inset, inset, end)} Z`;
  const pages = block(0.1, 0.89, 0.009);
  // The front board's rounded corners would otherwise show the page behind the book.
  const frontEdge = `${block(0, 0.13)} M${p(0.97, 0, 0)} L${p(1, 0, 0)} L${p(1, 1, 0)} L${p(0.025, 1, 0)} L${p(0.025, 0.97, 0)} L${p(0.97, 0.97, 0)} Z`;
  const ribbon = (x: number, z: number) => p(0.73 + x, 0.99, z);
  return (
    <Svg width={width} height={height} pointerEvents="none">
      <Path d={block(0, 1)} fill={cover.cloth} />
      <Path d={block(0, 1)} fill={BOOK_SHADOW.board} opacity={0.52} />
      <Path d={block(0.9, 0.95)} fill={cover.cloth} />
      <Path d={corner(0.91)} fill="none" stroke={cover.gold} strokeWidth={width * 0.002} opacity={0.65} />
      <Path d={pages} fill={cover.paper} />
      <Path
        d={`M${p(0, 1, 0)} L${p(1, 1, 0)} L${p(0.991, 0.991, 0.89)} L${p(0.025, 0.991, 0.89)} Z`}
        fill={BOOK_SHADOW.page}
        opacity={0.34}
      />
      <Path
        d={SECTIONS.map((z) => corner(z, 0.009)).join(" ")}
        fill="none"
        stroke={BOOK_SHADOW.page}
        strokeWidth={width * 0.0018}
        opacity={0.48}
      />
      <Path
        d={corner(0.58, 0.009)}
        fill="none"
        stroke={cover.paper}
        strokeWidth={width * 0.004}
        opacity={0.68}
      />
      <Path
        d={`M${ribbon(0, 0.32)} L${ribbon(0.056, 0.32)} L${ribbon(0.056, 1.18)} L${ribbon(0.028, 0.92)} L${ribbon(0, 1.18)} Z`}
        fill={cover.cloth}
      />
      <Path
        d={`M${ribbon(0.007, 0.32)} L${ribbon(0.007, 1.07)} M${ribbon(0.049, 0.32)} L${ribbon(0.049, 1.07)}`}
        fill="none"
        stroke={cover.gold}
        strokeWidth={width * 0.002}
      />
      <Path d={block(0.1, 0.34, 0.009)} fill={BOOK_SHADOW.page} opacity={0.25} />
      <Path d={frontEdge} fillRule="nonzero" fill={cover.cloth} />
      <Path d={frontEdge} fillRule="nonzero" fill={BOOK_SHADOW.board} opacity={0.36} />
    </Svg>
  );
}
