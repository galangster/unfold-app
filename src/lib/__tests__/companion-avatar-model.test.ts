import { HEAD, VIEWBOX, companionLayout } from '@/lib/companion-avatar-model';

describe('companion frame', () => {
  it('draws one unit as one point at its own height, with the head in the middle', () => {
    const layout = companionLayout(VIEWBOX.h);
    expect(layout.viewScale).toBe(1);
    expect(layout.headCenterX).toBeCloseTo(VIEWBOX.w / 2, 0);
    expect(layout.headCenterY - HEAD.r).toBeGreaterThan(0);
  });
});
