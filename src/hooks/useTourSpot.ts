import { useCallback, useContext, useEffect, useRef } from 'react';
import { useWindowDimensions, type View } from 'react-native';
import { TourOwner, useTodayTour, type TourSpot } from '@/lib/today-tour';

/** Who said last where each thing is. */
const saidBy: Partial<Record<TourSpot, object>> = {};

/**
 * Tells the tour of Today where something is on screen, while it runs. Spread
 * the result on a View. `light` is the point in it the tour's light comes to
 * rest on, such as a star.
 */
export function useTourSpot(spot: Exclude<TourSpot, 'places'>, light?: { x: number; y: number }) {
  const ref = useRef<View>(null);
  const owner = useContext(TourOwner);
  // Only the Today in front says where things are.
  const running = useTodayTour((tour) => tour.running && tour.owner === owner);
  const asked = useTodayTour((tour) => tour.asked);
  const { width, height } = useWindowDimensions();
  const lightX = light?.x;
  const lightY = light?.y;
  const measure = useCallback(() => {
    if (!running) return;
    ref.current?.measureInWindow?.((x, y, w, h) => {
      if (w <= 0 || h <= 0) return;
      saidBy[spot] = ref;
      useTodayTour.getState().mark(spot, {
        x, y, width: w, height: h,
        ...(lightX !== undefined && lightY !== undefined ? { light: { x: x + lightX, y: y + lightY } } : null),
      });
    });
  }, [lightX, lightY, running, spot]);
  useEffect(() => {
    if (!running) return;
    const frame = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(frame);
  }, [asked, height, measure, running, width]);
  useEffect(() => () => {
    // A card that takes this one's place says where it is a frame from now, and the light stays with it.
    // Only when none has by the frame after is the spot gone.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (saidBy[spot] !== ref) return;
      delete saidBy[spot];
      if (useTodayTour.getState().owner === owner) useTodayTour.getState().mark(spot, null);
    }));
  }, [owner, spot]);
  return { ref, onLayout: measure, collapsable: false } as const;
}
