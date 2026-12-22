import { useEffect, useState } from 'react';
import { bangkokNow } from '@/lib/slots';

/** Bangkok time, refreshed every 30 seconds so open pages stay correct. */
export function useBangkokNow() {
  const [now, setNow] = useState(() => bangkokNow());
  useEffect(() => {
    const update = () =>
      setNow((old) => {
        const next = bangkokNow();
        return next.date === old.date && next.minutes === old.minutes ? old : next;
      });
    update();
    const timer = window.setInterval(update, 30_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}
