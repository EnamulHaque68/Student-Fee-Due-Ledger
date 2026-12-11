export interface DependencyHealth {
  status: 'Healthy' | 'Degraded' | 'Unhealthy' | string;
  description?: string;
  durationMs?: number;
  error?: string | null;
}

export interface HealthReport {
  status: 'Healthy' | 'Degraded' | 'Unhealthy' | string;
  timestampUtc: string;
  timestampDhaka: string;
  totalDurationMs: number;
  checks: Record<string, DependencyHealth>;
}
