import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ErrorAlert } from '../components/ErrorAlert';
import { LoadingState } from '../components/LoadingState';
import { getStudents } from '../features/students/studentsApi';
import type { StudentListItem } from '../features/students/types';
import { formatTaka } from '../utils/currency';
import { formatDhakaDateTime } from '../utils/dhakaTime';

export function StudentListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('search') ?? '';
  const [students, setStudents] = useState<StudentListItem[]>([]);
  const [searchInput, setSearchInput] = useState(initialQuery);
  const [activeQuery, setActiveQuery] = useState(initialQuery);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const paramQuery = searchParams.get('search') ?? '';
    setSearchInput(paramQuery);
    setActiveQuery(paramQuery);
  }, [searchParams]);

  const loadStudents = useCallback(async (query: string) => {
    setLoading(true);
    setError(null);
    try {
      const list = await getStudents(query);
      setStudents(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load students.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStudents(activeQuery);
  }, [activeQuery, loadStudents]);

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = searchInput.trim();
    setActiveQuery(trimmed);
    setSearchParams(trimmed ? { search: trimmed } : {});
  }

  function handleClear() {
    setSearchInput('');
    setActiveQuery('');
    setSearchParams({});
  }

  return (
    <div className="page-stack">
      <section className="card">
        <div className="card-header">
          <div>
            <h2>Student List (Student তালিকা)</h2>
            <p className="muted">
              View admitted students, programs, total payable, valid paid total, and current due.
            </p>
          </div>
          <Link to="/admission" className="btn-primary">
            + Admit Student
          </Link>
        </div>

        <form onSubmit={handleSearchSubmit} className="search-bar" role="search">
          <input
            type="search"
            aria-label="Search students by name or mobile"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by student name or mobile number..."
          />
          <button type="submit" className="btn-primary" disabled={loading}>
            Search
          </button>
          {activeQuery && (
            <button
              type="button"
              className="btn-secondary"
              onClick={handleClear}
              disabled={loading}
            >
              Clear
            </button>
          )}
        </form>
      </section>

      <section className="card" aria-label="Students Table">
        {loading && <LoadingState message="Loading students..." />}
        <ErrorAlert message={error} onRetry={() => void loadStudents(activeQuery)} />

        {!loading && !error && students.length === 0 && (
          <div className="empty-state">
            {activeQuery
              ? `No students matched "${activeQuery}".`
              : 'No students have been admitted yet.'}
          </div>
        )}

        {!loading && students.length > 0 && (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Mobile</th>
                  <th>Program</th>
                  <th>Total Payable</th>
                  <th>Total Paid</th>
                  <th>Due</th>
                  <th>Admitted (BDT)</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {students.map((student) => (
                  <tr key={student.id}>
                    <td>{student.name}</td>
                    <td>{student.mobile}</td>
                    <td>{student.programName}</td>
                    <td>{formatTaka(student.totalPayable)}</td>
                    <td>{formatTaka(student.totalPaid)}</td>
                    <td>
                      <strong className={student.due > 0 ? 'text-due' : 'text-cleared'}>
                        {formatTaka(student.due)}
                      </strong>
                    </td>
                    <td>{formatDhakaDateTime(student.admittedAt)}</td>
                    <td>
                      <Link to={`/students/${student.id}`} className="btn-secondary">
                        Details / Pay
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
