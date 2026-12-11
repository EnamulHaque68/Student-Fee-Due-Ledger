import { useHealthCheck } from '../hooks/useHealthCheck';
import { getApiBaseUrl } from '../utils/env';
import { ErrorAlert } from './ErrorAlert';
import { LoadingState } from './LoadingState';

export function HealthStatusBanner() {
  const { report, loading, error, refresh } = useHealthCheck();

  return (
    <section className="card" aria-label="Backend Health Status">
      <div className="card-header">
        <div>
          <h3>System Connectivity Health</h3>
          <p className="muted">
            Backend API: <code>{getApiBaseUrl()}</code>
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => void refresh()}
          disabled={loading}
        >
          {loading ? 'Checking...' : 'Re-check Health'}
        </button>
      </div>

      {loading && (
        <LoadingState message="Checking backend, PostgreSQL, and Redis connectivity..." />
      )}
      <ErrorAlert message={error} onRetry={() => void refresh()} />

      {report && (
        <div className="health-grid">
          <div className={`health-pill status-${report.status.toLowerCase()}`}>
            <strong>Overall API:</strong> {report.status}
          </div>
          {Object.entries(report.checks).map(([name, check]) => (
            <div key={name} className={`health-pill status-${check.status.toLowerCase()}`}>
              <strong>{name}:</strong> {check.status}
              {check.description ? ` — ${check.description}` : ''}
              {check.error ? ` (${check.error})` : ''}
            </div>
          ))}
          <div className="muted">Server Dhaka Time: {report.timestampDhaka}</div>
        </div>
      )}
    </section>
  );
}
