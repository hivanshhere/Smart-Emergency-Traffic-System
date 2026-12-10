import MetricCard from './MetricCard.jsx';
import TrackingResults from './TrackingResults.jsx';

export const vehicleClasses = { car: 'Cars', motorcycle: 'Motorcycles', bus: 'Buses', truck: 'Trucks' };
const densityLabels = { low: 'Low', medium: 'Medium', high: 'High' };

export const phaseLabels = {
  idle: 'Ready to analyse', uploading: 'Uploading video', processing: 'Processing video',
  completed: 'Analysis complete', failed: 'Processing failed',
};

export function TrafficMetrics({ session, ai }) {
  const { report, phase, file } = session;
  const tracking = report?.tracking;
  const cards = [
    ['Visible vehicles', report?.observation?.visible_count, 'Peak frame detections', '◉'],
    ['Confirmed tracks', tracking?.last_frame?.tracked_count, 'Last processed frame', '⌖'],
    ['Unique vehicle IDs', tracking?.unique_count, 'Distinct ByteTrack IDs', '≋'],
    ['Crossing events', tracking?.crossing_count, 'Recorded counting-line events', '⇄'],
    ['Traffic density', densityLabels[report?.observation?.density], 'Peak frame density proxy', '▥'],
    ['AI processing', phase === 'idle'
      ? (ai?.status === 'ready' ? (file ? phaseLabels.idle : 'Ready') : ai ? 'AI unavailable' : 'Checking AI')
      : phaseLabels[phase], 'Current video session', '◆'],
  ];
  return <div className="kpi-grid">{cards.map(([label, value, description, icon]) => (
    <MetricCard key={label} label={label} value={value ?? '—'} description={description} icon={icon} />
  ))}</div>;
}

export function ClassChart({ values, title, description }) {
  const largest = Math.max(1, ...Object.keys(vehicleClasses).map((id) => values?.[id] ?? 0));
  return (
    <section className="surface panel">
      <h2 className="panel-title">{title}</h2>
      <p className="support-text">{description}</p>
      {values ? <dl className="class-chart">{Object.entries(vehicleClasses).map(([id, label]) => (
        <div className="class-row" key={id}>
          <dt>{label}</dt>
          <dd>
            <div className="chart-track" aria-hidden="true"><span style={{ width: `${100 * (values[id] ?? 0) / largest}%` }} /></div>
            <strong>{values[id] ?? '—'}</strong>
          </dd>
        </div>
      ))}</dl> : <div className="quiet-empty">Class counts appear after video analysis.</div>}
    </section>
  );
}

export function ProcessingMetrics({ metrics }) {
  if (!metrics?.performance) return null;
  const { performance, density_frame_counts: density } = metrics;
  return (
    <div className="artifact-meta">
      <span>{performance.processing_fps.toFixed(2)} FPS</span>
      <span>{performance.mean_frame_ms.toFixed(1)} ms per frame</span>
      {density && <span>Density across frames · {density.low} low · {density.medium} medium · {density.high} high</span>}
    </div>
  );
}

export function VehicleAnalytics({ session, onAnalyse }) {
  const report = session.report;
  return (
    <div className="page-stack">
      <div className="page-heading"><div><h1>Vehicle Tracking</h1>
        <p>Frame observations, confirmed tracks and crossing events for the current clip.</p></div></div>
      {report ? (
        <>
          <div className="section-line">
            <h2>Current video · {report.source}</h2>
            <span>Peak frame density · {densityLabels[report.observation.density] ?? 'Unavailable'}</span>
          </div>
          <div className="analytics-grid class-panels">
            <ClassChart values={report.observation.counts} title="Visible vehicles by class" description="Detections in the peak frame" />
            <ClassChart values={report.metrics?.detections?.class_counts} title="Detections across frames" description="Repeated frame detections are included" />
            <ClassChart values={report.tracking?.unique_class_counts} title="Unique IDs by class" description="Distinct ByteTrack IDs across the clip" />
          </div>
          <TrackingResults tracking={report.tracking} artifacts={report.artifacts} vehicleClasses={vehicleClasses} />
        </>
      ) : <section className="surface panel empty-feature">
        <span className="empty-icon" aria-hidden="true">⌖</span><h2>No tracking data for this session</h2>
        <p>Analyse a clip to view detected classes, confirmed tracks and recorded crossings.</p>
        <button type="button" className="control primary" onClick={onAnalyse}>Open Video Analysis</button>
      </section>}
    </div>
  );
}
