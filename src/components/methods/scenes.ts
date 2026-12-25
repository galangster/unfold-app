import type { SCENES, SceneName } from '@/lib/method-shapes';
import { arch, box, crown, folds, head, ring, robe } from './kit/figures';

/**
 * The eight places a reader can look around in, drawn in line. Each is made
 * from back to front: a part that is `solid` hides what is behind it. Nothing
 * here belongs to one story, so a boat is only a boat, with people in it.
 */
export interface Part { d: string; solid?: boolean; /** Finer and quieter, for what is far or inside a shape. */ fine?: boolean }
export interface Scene {
  parts: readonly Part[];
  /** Water that moves until the end: where its surface is, how high it runs, and whether it is in front. */
  water?: { y: number; high: number; front: boolean };
  /** Whether the drawing rocks on it. */
  rocks?: boolean;
  spots: Readonly<Record<string, readonly [number, number]>>;
}
/** The size every scene is drawn at. */
export const SCENE_VIEW = [360, 400] as const;

const person = (x: number, y: number, tall: number): Part[] => [
  { d: robe(x, y, tall) + head(x, y, tall), solid: true },
  { d: folds(x, y, tall), fine: true },
];
/** People further off, only their heads and shoulders. */
const crowd = (xs: readonly number[], y: number, tall: number): Part[] => xs.flatMap((x, i) => [{ d: robe(x, y + (i % 2) * 4, tall) + head(x, y + (i % 2) * 4, tall), solid: true, fine: true }]);
const tree = (x: number, y: number, tall: number): Part[] => [
  { d: `M${x - 5} ${y}C${x - 3} ${y - tall * 0.3} ${x - 4} ${y - tall * 0.45} ${x - 14} ${y - tall * 0.62}M${x + 5} ${y}C${x + 3} ${y - tall * 0.3} ${x + 5} ${y - tall * 0.45} ${x + 16} ${y - tall * 0.6}M${x} ${y - tall * 0.42}L${x + 1} ${y - tall * 0.7}` },
  { d: crown(x - 30, y - tall * 0.56, 26) + crown(x + 32, y - tall * 0.54, 24) },
  { d: crown(x, y - tall * 0.66, 38) },
];
const stones = (x: number, y: number, w: number): Part => ({ d: [[0, 0, 0.3], [0.34, 0, 0.22], [0.6, 0, 0.36], [0.16, 1, 0.3], [0.5, 1, 0.26]].map(([dx, row, dw]) => `M${x + dx * w} ${y - row * 11}h${dw * w}`).join(''), fine: true });
const ground = (y: number, dip = 0): Part => ({ d: `M-20 ${y}Q180 ${y + dip} 380 ${y}` });

export const SCENE_ART: { readonly [N in SceneName]: Scene & { spots: Readonly<Record<(typeof SCENES)[N][number], readonly [number, number]>> } } = {
  boat: {
    rocks: true,
    water: { y: 282, high: 15, front: true },
    parts: [
      { d: 'M178 40L178 262M173 262L173 44' },
      { d: 'M186 54C246 78 276 132 264 204L186 222Z', solid: true },
      { d: 'M186 96C220 104 246 122 261 148M186 138C218 142 246 154 267 176M186 180C214 182 242 188 265 200', fine: true },
      { d: 'M176 46L60 236M178 42L318 236', fine: true },
      ...person(106, 268, 76),
      ...person(142, 270, 82),
      ...person(286, 270, 62),
      { d: 'M36 228C58 256 74 262 102 262L286 262C310 262 322 246 332 220C338 284 304 330 262 330L112 330C68 330 40 286 36 228Z', solid: true },
      { d: 'M42 256C62 280 78 286 106 286L280 286C306 286 320 274 330 252M54 288C72 304 84 308 112 308L268 308C292 308 306 300 318 284', fine: true },
    ],
    spots: { stern: [288, 222], bow: [122, 208], mast: [178, 92], water: [56, 312], deck: [208, 254] },
  },
  house: {
    parts: [
      { d: box(34, 92, 292, 226), solid: true },
      { d: 'M34 92L20 78H340L326 92M20 78V68H340V78' },
      { d: box(62, 132, 44, 54) + 'M84 132V186M62 159H106' },
      { d: arch(232, 170, 66, 148) + 'M276 246a2.5 2.5 0 1 0 .1 0' },
      { d: 'M246 318V206M284 318V206M265 318V188', fine: true },
      { d: 'M46 318L66 238V200M46 318H92V262', fine: true },
      { d: box(108, 268, 100, 8), solid: true },
      { d: 'M120 276V318M196 276V318M130 268C130 256 148 256 148 268M158 268V250M154 268H162M158 250C154 244 158 238 158 238C158 238 162 244 158 250' },
      ...person(94, 318, 84),
      ...person(222, 318, 92),
      ground(318),
      { d: 'M20 336H340M44 354H316', fine: true },
    ],
    spots: { door: [266, 214], table: [158, 256], window: [84, 158], corner: [54, 262], floor: [168, 338] },
  },
  road: {
    parts: [
      { d: 'M-20 176C60 138 110 150 172 168C236 146 300 132 380 164' },
      { d: 'M-20 196C70 170 130 180 186 186C250 172 310 166 380 184', fine: true },
      { d: 'M182 186C168 230 116 292 26 392M196 186C210 236 262 304 344 392' },
      { d: 'M188 206V214M186 236V250M184 278V298M181 332V360', fine: true },
      ...tree(302, 286, 150),
      ...crowd([146, 164, 210, 226], 238, 44),
      ...person(186, 262, 74),
      ...person(66, 336, 76),
      { d: 'M36 338h62', fine: true },
      stones(214, 366, 76),
    ],
    spots: { ahead: [188, 196], roadside: [66, 296], crowd: [222, 222], tree: [302, 176], ground: [196, 344] },
  },
  hillside: {
    parts: [
      { d: 'M-20 268C70 250 122 130 196 118C262 124 300 218 380 244' },
      { d: 'M-20 292C80 270 130 166 198 154C262 162 306 246 380 268', fine: true },
      { d: 'M-20 320C90 296 140 210 200 196C262 206 306 278 380 296', fine: true },
      ...person(198, 128, 66),
      ...crowd([98, 122, 148, 236, 262, 288], 258, 46),
      ...crowd([70, 108, 176, 214, 252, 310], 306, 58),
      { d: 'M-20 346C90 322 260 326 380 344M-20 372C100 350 250 352 380 368' },
      { d: [30, 64, 128, 196, 246, 318].map((x, i) => `M${x} ${366 + (i % 3) * 8}q-3 -12 -8 -16m8 16q0 -14 2 -20m-2 20q4 -10 9 -13`).join(''), fine: true },
      { d: ring(292, 58, 16) + 'M44 62h54M62 72h52M210 34h42', fine: true },
    ],
    spots: { summit: [198, 86], slope: [78, 222], crowd: [212, 280], sky: [250, 50], grass: [128, 356] },
  },
  shore: {
    water: { y: 176, high: 4, front: false },
    parts: [
      { d: 'M-20 150H380' },
      { d: ring(82, 150, 24), fine: true },
      { d: 'M-20 150H380V172H-20Z', solid: true },
      { d: 'M236 176C246 196 256 202 272 202H318C334 202 342 192 350 174C350 210 334 226 312 226H278C254 226 240 206 236 176ZM296 202V118', solid: true },
      { d: 'M296 124L330 188H296M240 188C252 208 262 212 278 212H314C330 212 338 204 348 190', fine: true },
      { d: 'M-20 262C80 234 200 282 380 244V420H-20Z', solid: true },
      { d: 'M-20 282C90 256 210 302 380 266M-20 312C100 290 220 330 380 298', fine: true },
      ...person(228, 322, 88),
      { d: 'M100 338L150 326M102 326L148 338' },
      { d: 'M125 328C108 314 118 300 124 284C132 298 144 312 125 328ZM125 326C118 318 122 310 126 302C130 310 132 318 125 326' },
      { d: ring(158, 338, 5) + ring(92, 340, 4) + ring(108, 348, 5) + ring(142, 349, 4), fine: true },
      { d: 'M250 362h40M44 374h60M176 380h48', fine: true },
    ],
    spots: { water: [150, 206], boat: [294, 184], fire: [125, 300], sand: [286, 350], horizon: [82, 142] },
  },
  garden: {
    parts: [
      { d: 'M-20 232C80 214 270 214 380 232' },
      { d: arch(150, 118, 66, 108) + arch(158, 126, 50, 100), solid: true },
      { d: 'M183 118V226M158 160H208', fine: true },
      { d: 'M-20 170H150M216 170H380M-20 180H150M216 180H380' },
      stones(20, 212, 100),
      stones(240, 212, 100),
      { d: 'M172 226C166 270 134 322 80 392M196 226C206 272 236 326 292 392' },
      ...tree(66, 312, 190),
      ...tree(306, 296, 166),
      ...person(196, 312, 88),
      { d: 'M206 314C240 318 268 326 296 338', fine: true },
      { d: [36, 104, 246, 318].map((x) => `M${x} 362q-3 -12 -8 -16m8 16q0 -14 2 -20m-2 20q4 -10 9 -13`).join(''), fine: true },
    ],
    spots: { tree: [66, 176], gate: [183, 150], path: [176, 350], shadow: [262, 322], ground: [104, 354] },
  },
  tomb: {
    parts: [
      { d: 'M-20 318C6 210 62 104 178 92C284 92 344 190 380 288V420H-20Z', solid: true },
      { d: 'M16 306C40 214 86 132 176 120C262 118 312 196 344 280M52 304C72 232 108 160 176 148C240 146 282 206 308 274', fine: true },
      { d: arch(128, 184, 92, 134), solid: true },
      { d: arch(142, 200, 64, 118) },
      { d: 'M150 292H198M150 292V306H198V292M154 284C164 278 178 290 194 283', fine: true },
      { d: ring(266, 272, 47), solid: true },
      { d: ring(266, 272, 37) + ring(266, 272, 26) + ring(266, 272, 14), fine: true },
      { d: 'M-20 318H380V420H-20Z', solid: true },
      { d: 'M-20 338H380M10 358H350', fine: true },
      ...tree(46, 330, 130),
      ...person(108, 344, 78),
      { d: [70, 214, 262, 326].map((x) => `M${x} 384q-3 -12 -8 -16m8 16q0 -14 2 -20m-2 20q4 -10 9 -13`).join(''), fine: true },
      { d: ring(296, 58, 13), fine: true },
    ],
    spots: { stone: [266, 272], entrance: [174, 214], inside: [174, 288], garden: [46, 244], sky: [296, 58] },
  },
  temple: {
    parts: [
      { d: 'M58 112L180 52L302 112Z', solid: true },
      { d: 'M84 104L180 64L276 104M46 112H314V126H46Z' },
      ...[66, 108, 238, 280].map((x) => ({ d: `${box(x, 126, 16, 130)}M${x - 4} 126h24M${x - 4} 256h24`, solid: true })),
      ...[66, 108, 238, 280].map((x) => ({ d: `M${x + 5} 134V250M${x + 11} 134V250`, fine: true })),
      { d: arch(148, 146, 64, 110) + arch(156, 156, 48, 100) },
      { d: 'M180 156V256', fine: true },
      { d: 'M38 256H322V270H38ZM24 270H336V286H24ZM10 286H350V304H10Z', solid: true },
      { d: `${box(214, 312, 58, 36)}M208 312h70M222 312C222 298 234 292 238 276C246 292 262 298 262 312`, solid: true },
      ...person(130, 350, 88),
      ...crowd([34, 58, 82], 352, 66),
      { d: 'M-20 352H380M-20 372H380' },
      { d: 'M40 352L16 392M130 352L118 392M230 352L240 392M320 352L344 392', fine: true },
    ],
    spots: { steps: [180, 280], gate: [180, 200], altar: [242, 304], pillars: [74, 180], crowd: [58, 312] },
  },
};
