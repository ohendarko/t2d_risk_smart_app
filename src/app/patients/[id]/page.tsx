import { Suspense } from "react";
import { PatientView } from "@/components/patient/PatientView";

export default function PatientPage() {
  // The id is only known at request time, so the page shell is prerendered without it.
  return (
    <Suspense fallback={<p role="status">Loading patient…</p>}>
      <PatientView />
    </Suspense>
  );
}
