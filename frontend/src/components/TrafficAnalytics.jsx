import { useEffect, useState } from 'react';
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

function TrackingVideo({ src, annotated, poster }) {
  const [failed, setFailed] = useState(false);
  return <>
    <video className="tracking-player" aria-label={annotated ? 'Annotated video' : 'Original video'}
      controls playsInline preload="metadata" src={src} poster={poster} onError={() => setFailed(true)} />
    {failed && <p className="inline-error" role="alert">The browser could not play this video.</p>}
  </>;
}

function CurrentClip({ file, phase, jobId, report, error, onAnalyse }) {
  const [original, setOriginal] = useState(null);
  useEffect(() => {
    if (!file) return undefined;
    const url = URL.createObjectURL(file);
    setOriginal({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const playback = report?.artifacts?.playback;
  const source = playback ?? (!report && original?.file === file ? original.url : null);
  const { observation, artifacts, metrics, video } = report ?? {};
  return <section className="surface panel" aria-label="Current video">
    <div className="panel-heading"><div>
      <h2 className="panel-title">{report?.source ?? file?.name}</h2>
      <p className="support-text">{jobId ? `Job ${jobId}` : 'Local file selected'}</p>
    </div><span role="status" className="tag neutral">{phaseLabels[phase]}</span></div>
    {source && <><p className="support-text mt-2">{playback ? 'Annotated video · completed analysis' : 'Original video preview'}</p>
      <TrackingVideo key={source} src={source} annotated={Boolean(playback)} poster={artifacts?.preview} /></>}
    {report && !playback && artifacts?.preview && <figure className="video-preview">
      <img src={artifacts.preview} alt="Annotated peak frame for this job" />
      <figcaption>In-browser playback is unavailable for this job. Use its MP4 export.</figcaption>
    </figure>}
    {phase === 'processing' && <p className="support-text">The worker is processing frames. The annotated video appears after analysis completes.</p>}
    {error && <p className="inline-error" role="alert">{error}</p>}
    {report && <>
      <p className="support-text mt-2">{report.framesProcessed} processed frames · Peak frame {observation.frame_index + 1} at {observation.timestamp_sec.toFixed(2)} s
        {video && ` · ${video.width} × ${video.height} · Source ${video.fps.toFixed(2)} FPS`}</p>
      <ProcessingMetrics metrics={metrics} />
      <div className="artifact-links">
        {artifacts.video && <a className="control primary" href={artifacts.video}>Download annotated MP4</a>}
        {artifacts.frames && <a className="control secondary" href={artifacts.frames}>Frame counts CSV</a>}
        {artifacts.detections && <a className="control secondary" href={artifacts.detections}>Detections CSV</a>}
      </div>
    </>}
    {!report && (phase === 'idle' || phase === 'failed') && <button type="button" className="control secondary mt-3" onClick={onAnalyse}>Open Video Analysis</button>}
  </section>;
}

export function VehicleAnalytics({ session, onAnalyse }) {
  const report = session.report?.jobId === session.jobId ? session.report : null;
  return (
    <div className="page-stack">
      <div className="page-heading"><div><h1>Vehicle Tracking</h1>
        <p>Frame observations, confirmed tracks and crossing events for the current clip.</p></div></div>
      {(session.file || report) && <CurrentClip {...session} report={report} onAnalyse={onAnalyse} />}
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
          {report.peakDetections?.length > 0 && <section className="surface panel" aria-label="Peak frame detections">
            <h2 className="panel-title">Peak frame detections</h2>
            <ul className="mt-2 max-h-40 divide-y divide-slate-200 overflow-y-auto text-sm">
              {report.peakDetections.map((item, index) => <li className="py-2" key={index}>
                {vehicleClasses[item.vehicleClass]} · {(100 * item.confidence).toFixed(1)}% confidence
              </li>)}
            </ul>
          </section>}
          <TrackingResults tracking={report.tracking} artifacts={report.artifacts} vehicleClasses={vehicleClasses} />
        </>
      ) : !session.file && <section className="surface panel empty-feature">
        <span className="empty-icon" aria-hidden="true">⌖</span><h2>No tracking data for this session</h2>
        <p>Analyse a clip to view detected classes, confirmed tracks and recorded crossings.</p>
        <button type="button" className="control primary" onClick={onAnalyse}>Open Video Analysis</button>
      </section>}
    </div>
  );
}
