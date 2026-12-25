import React from "react";
import renderer, { act } from "react-test-renderer";
import { getSeriesCover } from "@/lib/series-cover";
import { figureOutline, skyFigureFor } from "@/lib/sky-figures";
import { Platform } from "react-native";
import { bookShadow, SeriesBookCover } from "../SeriesBookCover";

jest.mock("expo-linear-gradient", () => ({
  LinearGradient: "LinearGradient",
}));

jest.mock("react-native-svg", () => ({
  __esModule: true,
  default: "Svg",
  Circle: "Circle",
  Defs: "Defs",
  LinearGradient: "SvgLinearGradient",
  Stop: "Stop",
  G: "G",
  Path: "Path",
  Rect: "Rect",
}));

interface Point {
  x: number;
  y: number;
}

interface ParsedSubpath {
  closed: boolean;
  points: Point[];
}

function idForVariant(variant: number) {
  for (let index = 0; index < 1_000; index += 1) {
    const id = `geometry-${index}`;
    if (getSeriesCover(id).variant === variant) return id;
  }
  throw new Error(`No fixture ID found for cover variant ${variant}`);
}

function renderedBorderPaths(variant: number) {
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(
      <SeriesBookCover
        devotional={{
          id: idForVariant(variant),
          title: "Ordinary Hours",
          createdAt: "2026-09-15T00:00:00.000Z",
          seriesStartDate: "2026-09-15T00:00:00.000Z",
        }}
        width={200}
        height={280}
        showTitle={false}
      />,
    );
  });

  const paths = tree.root
    .findByProps({ testID: "series-cover-foil" })
    .findAll((node) => typeof node.props.d === "string")
    .map((node) => node.props.d)
    .filter((path): path is string => typeof path === "string");

  act(() => tree.unmount());
  return paths;
}

function parseSubpaths(path: string): ParsedSubpath[] {
  return path
    .split(/(?=M)/)
    .filter(Boolean)
    .map((subpath) => {
      const points = Array.from(
        subpath.matchAll(
          /[ML](-?(?:\d+(?:\.\d+)?|\.\d+))\s+(-?(?:\d+(?:\.\d+)?|\.\d+))/g,
        ),
        (match) => ({ x: Number(match[1]), y: Number(match[2]) }),
      );
      const residue = subpath
        .replace(
          /[ML]-?(?:\d+(?:\.\d+)?|\.\d+)\s+-?(?:\d+(?:\.\d+)?|\.\d+)/g,
          "",
        )
        .replace(/[Z\s]/g, "");
      if (residue !== "" || points.length === 0) {
        throw new Error(`Malformed border path: ${subpath.slice(0, 80)}`);
      }
      return { closed: subpath.trimEnd().endsWith("Z"), points };
    });
}

function distance(first: Point, second: Point) {
  return Math.hypot(second.x - first.x, second.y - first.y);
}

function allPoints(paths: string[]) {
  return paths.flatMap((path) =>
    parseSubpaths(path).flatMap((subpath) => subpath.points),
  );
}

describe("book shadow", () => {
  const original = Platform.OS;
  afterEach(() => { Platform.OS = original; });

  it("follows the drawn book in a browser instead of framing its open corners", () => {
    Platform.OS = "web";
    const shadow = bookShadow(200, 500);
    expect(shadow.filter).toMatch(/^drop-shadow\(4px 13px 15px /);
    expect(Object.keys(shadow)).toEqual(["filter"]);
  });

  it("keeps the native shadow on iOS", () => {
    Platform.OS = "ios";
    expect(bookShadow(200, 500)).toMatchObject({ shadowOpacity: 0.21, shadowRadius: 15, shadowOffset: { width: 4, height: 13 } });
    expect(bookShadow(200, 500)).not.toHaveProperty("backgroundColor");
  });
});

describe.each([
  { variant: 10, layers: 1 },
  { variant: 12, layers: 2 },
  { variant: 15, layers: 3 },
])("book cover border variant $variant", ({ variant, layers }) => {
  it("stays continuous and keeps its intended layer count", () => {
    const paths = renderedBorderPaths(variant);
    expect(paths).toHaveLength(layers);

    for (const path of paths) {
      const subpaths = parseSubpaths(path);
      for (const subpath of subpaths) {
        expect(subpath.points.length).toBeGreaterThan(20);
        for (let index = 1; index < subpath.points.length; index += 1) {
          expect(
            distance(subpath.points[index - 1], subpath.points[index]),
          ).toBeLessThan(2.6);
        }
        if (subpath.closed) {
          expect(distance(subpath.points[0], subpath.points.at(-1)!)).toBeLessThan(
            0.002,
          );
        }
      }

      if (variant !== 10) {
        const breaks = subpaths.map((subpath, index) =>
          distance(
            subpath.points.at(-1)!,
            subpaths[(index + 1) % subpaths.length].points[0],
          ),
        );
        expect(breaks.filter((gap) => gap > 0.002)).toHaveLength(1);
        expect(Math.max(...breaks)).toBeGreaterThan(40);
      }
    }
  });

  it("is vertically symmetric and remains inside the cover", () => {
    const points = allPoints(renderedBorderPaths(variant));

    for (const point of points) {
      expect(Number.isFinite(point.x) && Number.isFinite(point.y)).toBe(true);
      expect(point.x).toBeGreaterThanOrEqual(0);
      expect(point.x).toBeLessThanOrEqual(200);
      expect(point.y).toBeGreaterThanOrEqual(0);
      expect(point.y).toBeLessThanOrEqual(280);
    }

    const maximumMirrorError = Math.max(
      ...points.map((point) =>
        Math.min(
          ...points.map((candidate) =>
            distance({ x: 200 - point.x, y: point.y }, candidate),
          ),
        ),
      ),
    );
    expect(maximumMirrorError).toBeLessThan(0.05);
  });

  it("leaves a centered opening for the bottom imprint", () => {
    const bottomPoints = allPoints(renderedBorderPaths(variant)).filter(
      (point) => point.y >= 250,
    );
    const leftEdge = Math.max(
      ...bottomPoints.filter((point) => point.x < 100).map((point) => point.x),
    );
    const rightEdge = Math.min(
      ...bottomPoints.filter((point) => point.x > 100).map((point) => point.x),
    );

    expect(bottomPoints.length).toBeGreaterThan(0);
    expect(rightEdge - leftEdge).toBeGreaterThan(40);
    expect(rightEdge - leftEdge).toBeLessThan(100);
    expect((leftEdge + rightEdge) / 2).toBeCloseTo(100, 2);
    expect(bottomPoints.some((point) => Math.abs(point.x - 100) < 20)).toBe(
      false,
    );
  });
});

it("prints the title at its fitted size whatever the reader's text size", () => {
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(
      <SeriesBookCover devotional={{ id: "s1", title: "Strength for the Waiting", createdAt: "2026-12-21T00:00:00.000Z" } as never} width={200} height={280} />,
    );
  });
  const title = tree.root.findAll((node) => typeof node.props.children === "string" && node.props.children.startsWith("Strength"))[0];
  expect(title.props.allowFontScaling).toBe(false);
});

it.each([[200, 280], [96, 140]])("stamps the picture its days drew only once every day is read, on a %i point cover", (width, height) => {
  const picture = (read?: number) => {
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <SeriesBookCover devotional={{ id: "s1", title: "Rest", createdAt: "2026-12-21T00:00:00.000Z" }} width={width} height={height} read={read} />,
      );
    });
    return tree.root.findAll((node) => (node.type as unknown) === "Svg" && node.props.testID === "series-cover-picture");
  };
  expect(picture()).toHaveLength(0);
  expect(picture(6 / 7)).toHaveLength(0);
  const [stamped] = picture(1);
  expect(stamped.findAll((node) => (node.type as unknown) === "Path")[0].props.d).toBe(figureOutline(skyFigureFor("s1", "2026-12-21T00:00:00.000Z")));
});
