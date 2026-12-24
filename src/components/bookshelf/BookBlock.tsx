import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";
import type { projectBook } from "@/lib/series-book-geometry";
import { BOOK_GILT, BOOK_SHADOW } from '@/constants/palettes';
import type { SeriesCover } from "@/lib/series-cover";

interface Props {
  width: number;
  height: number;
  cover: SeriesCover;
  point: ReturnType<typeof projectBook>["point"];
  /** How much of the book has been read, 0 to 1. */
  read?: number;
}

/** The ribbon's place in a book whose reading is not known. */
const RIBBON_REST = 0.32;
/** The ribbon's place on day one and just before the end. Nearer the back board it would be a stub. */
const RIBBON_FIRST = 0.14;
const RIBBON_LAST = 0.7;

const SECTIONS = [0.22, 0.26, 0.36, 0.47, 0.51, 0.64, 0.73, 0.78, 0.84];

/**
 * Two cloth boards enclose a recessed stack. Paths share the same projected
 * corners. The ribbon leaves the pages where the reader is. A book read to
 * its end needs none, and has gilded edges.
 */
export function BookBlock({ width, height, point: p, cover, read }: Props) {
  const corner = (z: number, inset = 0) =>
    `M${p(1 - inset, inset, z)} L${p(1 - inset, 1 - inset, z)} L${p(0.025, 1 - inset, z)}`;
  const block = (start: number, end: number, inset = 0) =>
    `${corner(start, inset)} L${p(0.025, 1 - inset, end)} L${p(1 - inset, 1 - inset, end)} L${p(1 - inset, inset, end)} Z`;
  const pages = block(0.1, 0.89, 0.009);
  // The front board's rounded corners would otherwise show the page behind the book.
  const frontEdge = `${block(0, 0.13)} M${p(0.97, 0, 0)} L${p(1, 0, 0)} L${p(1, 1, 0)} L${p(0.025, 1, 0)} L${p(0.025, 0.97, 0)} L${p(0.97, 0.97, 0)} Z`;
  const finished = read !== undefined && read >= 1;
  const place = read === undefined ? RIBBON_REST : RIBBON_FIRST + Math.min(1, Math.max(0, read)) * (RIBBON_LAST - RIBBON_FIRST);
  const ribbon = (x: number, z: number) => p(0.73 + x, 0.99, z);
  return (
    <Svg width={width} height={height} pointerEvents="none">
      {finished && (
        <Defs>
          <LinearGradient id="gilt" x1="0" y1="0" x2="0" y2="1">
            {BOOK_GILT.map((color, index) => <Stop key={index} offset={index / (BOOK_GILT.length - 1)} stopColor={color} />)}
          </LinearGradient>
        </Defs>
      )}
      <Path d={block(0, 1)} fill={cover.cloth} />
      <Path d={block(0, 1)} fill={BOOK_SHADOW.board} opacity={0.52} />
      <Path d={block(0.9, 0.95)} fill={cover.cloth} />
      <Path d={corner(0.91)} fill="none" stroke={cover.gold} strokeWidth={width * 0.002} opacity={0.65} />
      <Path testID="book-pages" d={pages} fill={finished ? 'url(#gilt)' : cover.paper} />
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
      {!finished && (
        <>
          <Path
            testID="book-ribbon"
            d={`M${ribbon(0, place)} L${ribbon(0.056, place)} L${ribbon(0.056, 1.18)} L${ribbon(0.028, 0.92)} L${ribbon(0, 1.18)} Z`}
            fill={cover.cloth}
          />
          <Path
            d={`M${ribbon(0.007, place)} L${ribbon(0.007, 1.07)} M${ribbon(0.049, place)} L${ribbon(0.049, 1.07)}`}
            fill="none"
            stroke={cover.gold}
            strokeWidth={width * 0.002}
          />
        </>
      )}
      <Path d={block(0.1, 0.34, 0.009)} fill={BOOK_SHADOW.page} opacity={0.25} />
      <Path d={frontEdge} fillRule="nonzero" fill={cover.cloth} />
      <Path d={frontEdge} fillRule="nonzero" fill={BOOK_SHADOW.board} opacity={0.36} />
    </Svg>
  );
}
