import { HealthStatusBanner } from '../components/HealthStatusBanner';

export function OverviewPage() {
  return (
    <div className="page-stack">
      <section className="card">
        <h2>Project Foundation Ready (Phase 03)</h2>
        <p className="muted">
          Core Clean Architecture backend, React TypeScript frontend, environment configuration, and
          health endpoints are active. Business modules are scheduled for upcoming phases.
        </p>
      </section>
      <HealthStatusBanner />
    </div>
  );
}
