export default function MetricCard({ label, value, description }) {
  return (
    <article className="surface p-5 sm:p-6">
      <h2 className="text-sm font-semibold text-slate-600">{label}</h2>
      <p className="mt-2 break-words text-2xl font-semibold tracking-tight text-slate-900">{value}</p>
      <p className="mt-2 text-sm text-slate-600">{description}</p>
    </article>
  );
}
