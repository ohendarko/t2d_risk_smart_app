import { Suspense } from "react";
import { PatientList } from "@/components/patients/PatientList";

export default function PatientsPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Patients</h1>
      <Suspense fallback={<p role="status">Loading patients…</p>}>
        <PatientList />
      </Suspense>
    </div>
  );
}
