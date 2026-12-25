import Link from "next/link";
import { ageOn, displayName, formatDate, genderLabel, today } from "@/lib/fhir/format";
import type { PatientWithId } from "@/lib/fhir/patients";

export function PatientCard({ patient }: { patient: PatientWithId }) {
  const age = ageOn(patient.birthDate, today());
  return (
    <Link
      href={`/patients/${encodeURIComponent(patient.id)}`}
      // Prefetching would send the id of every listed patient to the app's server.
      prefetch={false}
      className="block h-full rounded-lg border border-slate-300 bg-white p-4 hover:border-sky-700 hover:bg-sky-50"
    >
      <span className="block font-semibold">{displayName(patient)}</span>
      <span className="mt-1 block text-sm text-slate-700">
        {genderLabel(patient.gender)},{" "}
        {age === null ? "age not known" : `${age} years`}
      </span>
      <span className="block text-sm text-slate-700">
        Born {formatDate(patient.birthDate)}
      </span>
    </Link>
  );
}
