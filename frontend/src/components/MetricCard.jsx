export default function MetricCard({ label, value, description, icon }) {
  return (
    <article className="surface kpi">
      <div className="kpi-label">{label}{icon && <span aria-hidden="true">{icon}</span>}</div>
      <p className="kpi-value">{value}</p>
      <p className="support-text">{description}</p>
    </article>
  );
}
