"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback } from "react";
import { FhirErrorPanel } from "@/components/FhirErrorPanel";
import { patientsHref } from "@/components/patients/lastSearch";
import { useSmartClient } from "@/components/SessionGuard";
import { useLoad } from "@/components/useLoad";
import {
  ageOn,
  displayName,
  formatDate,
  genderLabel,
  today,
} from "@/lib/fhir/format";
import { fetchPatient, medicalRecordNumber } from "@/lib/fhir/patient";
import type { Patient } from "@/lib/fhir/types";
import { EligibilitySection } from "./EligibilitySection";

export function PatientView() {
  const { id } = useParams<{ id: string }>();
  return (
    <div className="space-y-8">
      <Link href={patientsHref()} className="inline-block text-sky-900 underline">
        Back to patients
      </Link>
      {/* The key discards everything about one patient before showing another. */}
      <LoadedPatient key={id} id={id} />
    </div>
  );
}

function LoadedPatient({ id }: { id: string }) {
  const client = useSmartClient();
  const load = useCallback(
    (signal: AbortSignal) => fetchPatient(client, id, signal),
    [client, id],
  );
  const { state, retry } = useLoad(load);

  if (state.status === "loading") {
    return <p role="status">Loading patient…</p>;
  }
  if (state.status === "failed") {
    return (
      <FhirErrorPanel
        title="Could not load this patient"
        error={state.error}
        onRetry={retry}
      />
    );
  }
  if (state.data === null) {
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Patient not found</h1>
        <p>The FHIR server has no patient with this id.</p>
      </div>
    );
  }
  return (
    <>
      <PatientHeader patient={state.data} />
      <EligibilitySection patient={state.data} patientId={id} />
    </>
  );
}

function PatientHeader({ patient }: { patient: Patient }) {
  const age = ageOn(patient.birthDate, today());
  const details = [
    ["Birth date", formatDate(patient.birthDate)],
    ["Age today", age === null ? "not known" : `${age} years`],
    ["Gender", genderLabel(patient.gender)],
    ["MRN", medicalRecordNumber(patient) ?? "not recorded"],
  ];
  return (
    <section aria-labelledby="patient-name" className="space-y-3">
      <h1 id="patient-name" className="text-2xl font-semibold">
        {displayName(patient)}
      </h1>
      <dl className="flex flex-wrap gap-x-10 gap-y-3">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-slate-600">{label}</dt>
            <dd className="font-medium break-all">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
