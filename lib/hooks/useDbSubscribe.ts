import { useEffect, useState } from 'react';
import { db } from '../storage';

/**
 * Hook to automatically trigger a re-render when the database is mutated.
 * Use this in components that render lists or data from `db` and need to
 * reactively update when another component modifies the data.
 */
export function useDbSubscribe() {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let active = true;
    let scheduled = false;

    const scheduleTick = () => {
      if (!active || scheduled) return;
      scheduled = true;
      const flush = () => {
        scheduled = false;
        if (active) {
          setTick(t => t + 1);
        }
      };
      if (typeof queueMicrotask === 'function') {
        queueMicrotask(flush);
      } else {
        Promise.resolve().then(flush);
      }
    };

    const unsubscribe = db.subscribe(scheduleTick);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return tick;
}
