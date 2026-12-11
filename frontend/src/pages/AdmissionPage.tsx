import { AdmissionForm } from '../features/admission/AdmissionForm';

export function AdmissionPage() {
  return (
    <div className="page-stack">
      <section className="card">
        <h2>Student Admission (ভর্তি)</h2>
        <p className="muted">
          Enroll a student into one program with one or more courses. Fees and discounts are frozen
          as an immutable admission snapshot.
        </p>
      </section>

      <AdmissionForm />
    </div>
  );
}
