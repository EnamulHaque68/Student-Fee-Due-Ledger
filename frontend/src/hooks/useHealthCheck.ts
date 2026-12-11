import { useCallback, useEffect, useState } from 'react';
import { fetchSystemHealth } from '../services/healthService';
import type { HealthReport } from '../types/health';

export function useHealthCheck() {
  const [report, setReport] = useState<HealthReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSystemHealth();
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Health check failed.');
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { report, loading, error, refresh };
}
