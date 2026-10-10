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
    const unsubscribe = db.subscribe(() => {
      setTick(t => t + 1);
    });
    return unsubscribe;
  }, []);

  return tick;
}
