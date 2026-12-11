import { BranchManagement } from '../features/branches/BranchManagement';
import { ProgramManagement } from '../features/programs/ProgramManagement';

export function SetupPage() {
  return (
    <div className="page-stack">
      <section className="card">
        <h2>Setup (Admin)</h2>
        <p className="muted">
          Configure training institute branches, create programs with courses, and update current
          course fees for future admissions.
        </p>
      </section>

      <BranchManagement />
      <ProgramManagement />
    </div>
  );
}
