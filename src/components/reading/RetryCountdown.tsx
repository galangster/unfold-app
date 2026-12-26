import { useEffect, useState } from 'react';

const secondsUntil = (at: number) => Math.max(0, Math.ceil((at - Date.now()) / 1000));

/** "Trying again in 12s". It ticks by itself, so the page around it isn't drawn anew each second. */
export function RetryCountdown({ at }: { at: number }) {
  const [seconds, setSeconds] = useState(() => secondsUntil(at));

  useEffect(() => {
    const update = () => setSeconds(secondsUntil(at));
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [at]);

  return `Trying again in ${seconds}s`;
}
