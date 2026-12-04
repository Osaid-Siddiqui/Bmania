import { useEffect, useState, useCallback } from 'react';
import { dataService, subscribeDbChange } from '../services/dataService';

export function useDataQuery<T>(loader: () => Promise<T>, initialValue: T): {
  data: T;
  loading: boolean;
  refresh: () => void;
} {
  const [data, setData] = useState<T>(initialValue);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => {
    setTick((t) => t + 1);
  }, []);

  useEffect(() => {
    const unsub = subscribeDbChange(() => setTick((t) => t + 1));
    return unsub;
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await dataService.init();
        const res = await loader();
        if (!cancelled) {
          setData(res);
          setLoading(false);
        }
      } catch (err) {
        console.error('Data query failed:', err);
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick]);

  return { data, loading, refresh };
}
