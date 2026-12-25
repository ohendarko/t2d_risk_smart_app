import Link from "next/link";
import { APP_NAME } from "@/lib/site";

export function SiteHeader() {
  return (
    <header className="border-b border-slate-300 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="text-lg font-semibold text-slate-900">
          {APP_NAME}
        </Link>
      </div>
    </header>
  );
}
