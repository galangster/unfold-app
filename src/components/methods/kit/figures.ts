/**
 * Small shapes the drawings are made of, as SVG paths in a drawing's own
 * coordinates. People are a robe and a head and nothing more, so nobody in the
 * Bible is given a face.
 */
const n = (value: number) => value.toFixed(1);

/** Someone standing at `x`, their feet on `y`, `tall` from feet to crown. */
export const robe = (x: number, y: number, tall: number): string => {
  const w = tall * 0.2;
  const neck = y - tall * 0.83;
  return `M${n(x - w)} ${n(y)}C${n(x - w * 0.86)} ${n(y - tall * 0.34)} ${n(x - w * 0.86)} ${n(y - tall * 0.6)} ${n(x - w * 0.66)} ${n(y - tall * 0.72)}Q${n(x - w * 0.42)} ${n(neck)} ${n(x)} ${n(neck)}Q${n(x + w * 0.42)} ${n(neck)} ${n(x + w * 0.66)} ${n(y - tall * 0.72)}C${n(x + w * 0.86)} ${n(y - tall * 0.6)} ${n(x + w * 0.86)} ${n(y - tall * 0.34)} ${n(x + w)} ${n(y)}Z`;
};
/** The folds of a robe, which is what makes a bell a person. */
export const folds = (x: number, y: number, tall: number): string => {
  const w = tall * 0.2;
  return `M${n(x - w * 0.36)} ${n(y)}Q${n(x - w * 0.34)} ${n(y - tall * 0.4)} ${n(x - w * 0.05)} ${n(y - tall * 0.72)}M${n(x + w * 0.4)} ${n(y)}Q${n(x + w * 0.4)} ${n(y - tall * 0.34)} ${n(x + w * 0.1)} ${n(y - tall * 0.62)}`;
};
export const ring = (x: number, y: number, r: number): string => `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(r * 2)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-r * 2)} 0Z`;
export const head = (x: number, y: number, tall: number): string => ring(x, y - tall * 0.912, tall * 0.082);

export const box = (x: number, y: number, w: number, h: number): string => `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`;
/** A doorway: two posts and a round top. */
export const arch = (x: number, y: number, w: number, h: number): string => `M${n(x)} ${n(y + h)}V${n(y + w / 2)}A${n(w / 2)} ${n(w / 2)} 0 0 1 ${n(x + w)} ${n(y + w / 2)}V${n(y + h)}`;
/** A crown of leaves as arcs one inside another, like the rings a light throws. */
export const crown = (x: number, y: number, r: number): string => [1, 0.72, 0.44].map((k) => `M${n(x - r * k)} ${n(y)}A${n(r * k)} ${n(r * k)} 0 0 1 ${n(x + r * k)} ${n(y)}`).join('');
