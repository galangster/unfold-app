import { Size } from '@/constants/spacing';
import { fingerFrom, LAMP_HOLD, lampPlaces, lightOn, PLACE_FOOT, placeRoom, placeUnder } from '../lamp';

const phone = lampPlaces(393, 720);
/** The place a flick chooses: from where it landed on the lamp, this far right and up. */
const flick = (right: number, up: number, landed = { x: 0, up: 0 }) => {
  const finger = fingerFrom(landed.x + right, landed.up + up, landed.x, landed.up);
  return placeUnder(finger.x, finger.up, phone, -1);
};

describe('the lamp', () => {
  it('stands the places left to right, each clear of the next and of the sides', () => {
    for (const width of [320, 375, 393, 440, 951]) {
      for (const text of [1, 1.35]) {
        const places = lampPlaces(width, 560, text);
        expect(places.map(({ x }) => x)).toEqual([...places.map(({ x }) => x)].sort((a, b) => a - b));
        for (const { x, up } of places) {
          expect(Math.abs(x) + 30).toBeLessThanOrEqual(width / 2);
          expect(up).toBeGreaterThan(80);
          expect(up).toBeLessThan(560 - 60);
        }
      }
    }
  });

  it('gives each place its own taps, over its name and its sign', () => {
    for (const width of [320, 375, 393, 951]) {
      for (const [height, text] of [[720, 1], [720, 1.35], [300, 1]]) {
        const places = lampPlaces(width, height, text);
        const boxes = places.map((place, index) => {
          const room = placeRoom(places, index);
          const foot = place.up - PLACE_FOOT;
          return { left: place.x - room.width / 2, right: place.x + room.width / 2, foot, head: foot + room.height };
        });
        boxes.forEach((a, index) => {
          boxes.slice(index + 1).forEach((b) => {
            expect(a.right <= b.left || b.right <= a.left || a.head <= b.foot || b.head <= a.foot).toBe(true);
          });
          expect(a.right - a.left).toBeGreaterThanOrEqual(Size.touch);
          expect(a.head - a.foot).toBeGreaterThanOrEqual(Size.touch);
        });
      }
    }
  });

  it('goes to a place on a short flick its way', () => {
    expect([flick(-66, 40), flick(-50, 66), flick(-14, 70), flick(14, 70), flick(50, 66), flick(66, 40)]).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('reads a flick from where the finger landed, so a thumb at the edge of the lamp goes where it points', () => {
    expect(flick(-14, 64, { x: 30, up: -16 })).toBe(2);
    expect(flick(14, 64, { x: -30, up: 12 })).toBe(3);
  });

  it('means the name under a finger that has gone all the way, wherever it landed', () => {
    phone.forEach((place, index) => {
      const finger = fingerFrom(place.x, place.up, 30, -10);
      expect(placeUnder(finger.x, finger.up, phone, -1)).toBe(index);
    });
  });

  it('chooses nothing on the lamp, below it, or once the finger comes back', () => {
    expect(placeUnder(0, LAMP_HOLD - 4, phone, -1)).toBe(-1);
    expect(placeUnder(20, -60, phone, -1)).toBe(-1);
    expect(placeUnder(0, 10, phone, 2)).toBe(-1);
  });

  it('holds on to a place a little past the middle, so it never flickers between two', () => {
    const between = (Math.atan2(phone[2].x, phone[2].up) + Math.atan2(phone[3].x, phone[3].up)) / 2;
    const at = (angle: number, before: number) => placeUnder(Math.sin(angle) * 150, Math.cos(angle) * 150, phone, before);
    expect(at(between + 0.02, 2)).toBe(2);
    expect(at(between - 0.02, 3)).toBe(3);
    expect(at(between + 0.06, 2)).toBe(3);
  });

  it('leads the light up the road and stops it short of the name', () => {
    const place = phone[3];
    expect(lightOn(place, 0)).toEqual({ x: 0, up: 0 });
    const far = lightOn(place, 1000);
    expect(far.up).toBeLessThan(place.up - 24);
    expect(far.x).toBeLessThan(place.x);
    expect(lightOn(place, 100).up).toBeLessThan(far.up);
  });
});
