import { BranchForm } from './BranchForm';
import { BranchList } from './BranchList';
import { useBranchContext } from './BranchContext';

export function BranchManagement() {
  const { branches, loading, error, reloadBranches, appendBranch } = useBranchContext();

  return (
    <div className="page-stack">
      <BranchForm onBranchCreated={appendBranch} />
      <BranchList
        branches={branches}
        loading={loading}
        error={error}
        onRetry={() => void reloadBranches()}
      />
    </div>
  );
}
