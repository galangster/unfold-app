import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { DAY } from './content';

export type Hour = { /** The sky's own hour: 0 dawn, 1 noon, 2 dusk, 3 the deep of the night. */ sky: number; greeting: string; /** The light has gone, and Today is dark, until the reader picks a page of their own. */ late: boolean };

/** The reader's part of the day, as the sky shows it and as Today says it. */
export function hourOf(date: Date): Hour {
  const t = date.getHours() + date.getMinutes() / 60;
  const part = t >= 4 && t < 12 ? DAY.parts.morning : t >= 12 && t < 17 ? DAY.parts.afternoon : t >= 17 && t < 21 ? DAY.parts.evening : DAY.parts.night;
  const sky = t < 4 || t >= 21 ? 3 : t < 8 ? 0 : t < 12 ? (t - 8) / 4 : t < 15 ? 1 : t < 17.7 ? 1 + (t - 15) / 2.7 : 2;
  return { sky, late: t >= 19 || t < 4, greeting: `${DAY.weekday} ${part}` };
}

/** Told again when the reader comes back to the app. */
export function useHour(): Hour {
  const [hour, setHour] = useState(() => hourOf(new Date()));
  useEffect(() => {
    const s = AppState.addEventListener('change', (now) => { if (now === 'active') setHour((was) => { const next = hourOf(new Date()); return next.sky === was.sky && next.greeting === was.greeting && next.late === was.late ? was : next; }); });
    return () => s.remove();
  }, []);
  return hour;
}
