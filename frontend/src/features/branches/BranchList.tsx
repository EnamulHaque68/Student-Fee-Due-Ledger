import { ErrorAlert } from '../../components/ErrorAlert';
import { LoadingState } from '../../components/LoadingState';
import { formatDhakaDateTime } from '../../utils/dhakaTime';
import type { Branch } from './types';

interface BranchListProps {
  branches: Branch[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export function BranchList({ branches, loading, error, onRetry }: BranchListProps) {
  return (
    <section className="card" aria-label="Branch List">
      <div className="card-header">
        <div>
          <h3>Branches</h3>
          <p className="muted">
            All configured institute branches and their 2-digit receipt code prefixes.
          </p>
        </div>
        <button type="button" className="btn-secondary" onClick={onRetry} disabled={loading}>
          Refresh
        </button>
      </div>

      {loading && <LoadingState message="Loading branches..." />}
      <ErrorAlert message={error} onRetry={onRetry} />

      {!loading && !error && branches.length === 0 && (
        <div className="empty-state">
          No branches have been added yet. Create your first branch above.
        </div>
      )}

      {!loading && branches.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Branch Name</th>
                <th>Receipt Prefix</th>
                <th>Created At (BDT)</th>
              </tr>
            </thead>
            <tbody>
              {branches.map((branch) => (
                <tr key={branch.id}>
                  <td>
                    <code>{branch.code}</code>
                  </td>
                  <td>{branch.name}</td>
                  <td>
                    <code>{branch.code}XXXXXXXX</code>
                  </td>
                  <td>{formatDhakaDateTime(branch.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
