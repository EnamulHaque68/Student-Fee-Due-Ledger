import { BranchManagement } from '../features/branches/BranchManagement';

export function SetupPage() {
  return (
    <div className="page-stack">
      <section className="card">
        <h2>Setup (Admin)</h2>
        <p className="muted">
          Manage training institute branches below. Program &amp; course setup and course fee
          updates will be added in Phase 06.
        </p>
      </section>

      <BranchManagement />
    </div>
  );
}
