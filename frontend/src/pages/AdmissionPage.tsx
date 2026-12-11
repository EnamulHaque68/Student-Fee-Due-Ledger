import { AdmissionForm } from '../features/admission/AdmissionForm';

export function AdmissionPage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Student Admission</h2>
        <p className="mt-0.5 text-sm text-slate-500">
          Enroll a student into an institute program with selected courses and optional discount
          percentage.
        </p>
      </div>

      <AdmissionForm />
    </div>
  );
}
