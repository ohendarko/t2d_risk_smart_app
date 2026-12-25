/** The one look for "something went wrong", so it never resembles an empty result. */
export function ErrorPanel({
  title,
  message,
  children,
}: {
  title: string;
  message?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      role="alert"
      className="space-y-3 rounded border-l-4 border-red-700 bg-red-50 px-4 py-3 text-red-950"
    >
      <p className="font-semibold">{title}</p>
      {message && <p>{message}</p>}
      {children}
    </div>
  );
}
