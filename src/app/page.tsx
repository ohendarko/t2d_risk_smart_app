import Link from "next/link";
import { APP_NAME, SYNTHETIC_NOTICE } from "@/lib/site";

export default function Home() {
  return (
    <div className="container flex mx-auto items-center">
      <div className="max-w-2xl mx-auto space-y-6 py-8 flex-1">
        <h1 className="text-3xl font-semibold">{APP_NAME}</h1>
        <p className="text-lg text-slate-700">
          Estimates the risk of an emergency or inpatient visit in the 12 months
          after a new type 2 diabetes diagnosis, from a patient&apos;s FHIR record.
        </p>
        <p className="rounded border-l-4 border-amber-600 bg-amber-50 px-4 py-3 font-medium text-amber-950">
          {SYNTHETIC_NOTICE}
        </p>
        <Link
          href="/launch"
          className="inline-block rounded bg-sky-800 px-5 py-3 font-medium text-white hover:bg-sky-900"
        >
          Sign in
        </Link>
      </div>
    </div>
  );
}
