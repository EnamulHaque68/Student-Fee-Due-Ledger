import { ProgramForm } from './ProgramForm';
import { ProgramList } from './ProgramList';
import { usePrograms } from './usePrograms';

export function ProgramManagement() {
  const { programs, loading, error, reloadPrograms, appendProgram, applyCourseUpdate } =
    usePrograms();

  return (
    <div className="page-stack">
      <ProgramForm onProgramCreated={appendProgram} />
      <ProgramList
        programs={programs}
        loading={loading}
        error={error}
        onRetry={() => void reloadPrograms()}
        onCourseUpdated={applyCourseUpdate}
      />
    </div>
  );
}
