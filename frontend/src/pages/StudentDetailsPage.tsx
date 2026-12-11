import { useParams } from 'react-router-dom';

export function StudentDetailsPage() {
  const { studentId } = useParams<{ studentId: string }>();

  return (
    <section className="card">
      <h2>Student Details</h2>
      <p className="muted">
        Student ledger, payment collection (&ldquo;টাকা নাও&rdquo;), and reversal UI for student{' '}
        <code>{studentId}</code> will be implemented in Phase 11.
      </p>
    </section>
  );
}
