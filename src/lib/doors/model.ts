/**
 * The tower and its doors as `scripts/doors/bake.ts` writes them: solids and
 * lines ready for the graphics chip, so a phone never has to build one. A file
 * is a few words about itself (JSON), then the numbers.
 */

/** "DOOR", so that anything else is known at once. */
export const MAGIC = 0x524f4f44;
/** How far a corner can be from the middle. Places are kept as shares of this. */
export const REACH = 8;
/** Tones and widths are kept as whole steps of these. */
export const TONES = 28;
export const WEIGHTS = 100;
export const SOLID_BYTES = 12;
export const LINE_BYTES = 16;
/** Parts from this number on are cloths, which the shader folds. */
export const CLOTH = 40;
/** The most parts one door can have. The shader has room for as many. */
export const MOST_PARTS = 24;

export interface ModelPart {
  name: string;
  at: [number, number, number];
  /** A stone that has fallen: where it belongs and where it lies, each as a place and a turn. */
  home?: number[];
  fell?: number[];
}

export interface ModelHead {
  parts: ModelPart[];
  corners: number;
  indices: number;
  /** The order of the corners takes four bytes each instead of two. */
  wide: boolean;
  lines: number;
  /** Corners of the way in, and of the tower's lit windows. */
  way: number;
  windows: number;
}

export interface Model extends ModelHead {
  solidBytes: Uint8Array;
  lineBytes: Uint8Array;
  wayAt: Float32Array;
  windowsAt: Float32Array;
  order: Uint16Array | Uint32Array;
}

export function readModel(file: Uint8Array): Model {
  // Its own copy, so that every list starts on a whole number of bytes.
  const bytes = file.slice().buffer;
  const view = new DataView(bytes);
  if (bytes.byteLength < 8 || view.getUint32(0, true) !== MAGIC) throw new Error('This is not a door');
  const said = view.getUint32(4, true);
  let words = '';
  for (let i = 0; i < said; i++) words += String.fromCharCode(view.getUint8(8 + i));
  const head = JSON.parse(words) as ModelHead;
  let at = 8 + said;
  const next = (length: number) => {
    const from = at;
    at += length;
    if (at > bytes.byteLength) throw new Error('This door is cut short');
    return from;
  };
  return {
    ...head,
    solidBytes: new Uint8Array(bytes, next(head.corners * SOLID_BYTES), head.corners * SOLID_BYTES),
    lineBytes: new Uint8Array(bytes, next(head.lines * LINE_BYTES), head.lines * LINE_BYTES),
    wayAt: new Float32Array(bytes, next(head.way * 12), head.way * 3),
    windowsAt: new Float32Array(bytes, next(head.windows * 12), head.windows * 3),
    order: head.wide
      ? new Uint32Array(bytes, next(head.indices * 4), head.indices)
      : new Uint16Array(bytes, next(head.indices * 2), head.indices),
  };
}
