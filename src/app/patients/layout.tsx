import { SessionGuard } from "@/components/SessionGuard";

/** Covers /patients and every page below it. */
export default function PatientsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <SessionGuard>{children}</SessionGuard>;
}
