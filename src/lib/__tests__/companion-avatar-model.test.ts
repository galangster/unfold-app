import { COMPANION_SPHERE_SCALE, COMPANION_SPLIT_X, HEAD, VIEWBOX, companionLayout } from '@/lib/companion-avatar-model';

describe('companion frame', () => {
  it('draws one unit as one point at its own height, with the head in the middle', () => {
    const layout = companionLayout(VIEWBOX.h);
    expect(layout.viewScale).toBe(1);
    expect(layout.headCenterX).toBeCloseTo(VIEWBOX.w / 2, 0);
    expect(layout.headCenterY - HEAD.r).toBeGreaterThan(0);
  });

  it('keeps all three thinking pearls inside the frame', () => {
    const { headCenterX } = companionLayout(VIEWBOX.h);
    const reach = COMPANION_SPLIT_X + HEAD.r * COMPANION_SPHERE_SCALE;
    expect(headCenterX - reach).toBeGreaterThan(0);
    expect(headCenterX + reach).toBeLessThan(VIEWBOX.w);
  });
});
