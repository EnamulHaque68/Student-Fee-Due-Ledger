import { Activity, Database, RefreshCw, Server } from 'lucide-react';
import { useHealthCheck } from '../hooks/useHealthCheck';
import { getApiBaseUrl } from '../utils/env';
import { ErrorAlert } from './ErrorAlert';
import { LoadingState } from './LoadingState';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';

export function HealthStatusBanner() {
  const { report, loading, error, refresh } = useHealthCheck();

  return (
    <Card aria-label="Backend Health Status">
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Activity className="h-4 w-4 text-blue-600" aria-hidden="true" />
            System Connectivity
          </CardTitle>
          <CardDescription className="mt-0.5 text-xs">
            API: <code className="rounded bg-slate-100 px-1 py-0.5">{getApiBaseUrl()}</code>
          </CardDescription>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => void refresh()}
          disabled={loading}
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          {loading ? 'Checking...' : 'Re-check Health'}
        </Button>
      </CardHeader>

      <CardContent className="space-y-2.5 pt-4">
        {loading && (
          <LoadingState message="Checking backend, PostgreSQL, and Redis connectivity..." />
        )}
        <ErrorAlert message={error} onRetry={() => void refresh()} />

        {report && (
          <div className="space-y-2">
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs">
              <span className="flex items-center gap-2 font-semibold text-slate-700">
                <Server className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                Overall API:
              </span>
              <Badge
                variant={report.status.toLowerCase() === 'healthy' ? 'success' : 'destructive'}
              >
                {report.status}
              </Badge>
            </div>

            {Object.entries(report.checks).map(([name, check]) => {
              const healthy = check.status.toLowerCase() === 'healthy';
              return (
                <div
                  key={name}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-semibold capitalize text-slate-700">
                      <Database className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      {name}
                    </span>
                    <Badge variant={healthy ? 'success' : 'destructive'}>{check.status}</Badge>
                  </div>
                  {(check.description || check.error) && (
                    <p className="mt-1 text-[11px] text-slate-500">
                      {check.description}
                      {check.error ? ` (${check.error})` : ''}
                    </p>
                  )}
                </div>
              );
            })}

            <div className="pt-1 text-[11px] text-slate-400">
              Server Dhaka Time: {report.timestampDhaka}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
