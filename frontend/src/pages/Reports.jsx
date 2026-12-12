import { useEffect, useState } from 'react';
import { getValidation } from '../services/trafficApi.js';
import { ClassChart, ProcessingMetrics, vehicleClasses } from '../components/TrafficAnalytics.jsx';
import MetricCard from '../components/MetricCard.jsx';

const archives = [
  ['Detection validation', 'Highway sampling, manual boxes and count comparison.', () => import('../../../docs/testing/vehicle_detection_validation.md?raw')],
  ['Tracking validation', 'Highway and urban trajectories, interruptions and ID-switch observations.', () => import('../../../docs/testing/tracking_validation.md?raw')],
  ['Performance results', 'Detection and tracking processing FPS, latency and paired benchmarks.', () => import('../../../docs/testing/tracking_metrics.md?raw')],
  ['Density calibration', 'Camera-specific density thresholds and review notes.', () => import('../../../docs/testing/density_calibration.md?raw')],
  ['Unique vehicle counting', 'Count definitions, direction rules and duplicate-event checks.', () => import('../../../docs/testing/unique_vehicle_counting.md?raw')],
  ['SUMO experiment comparison', 'Five paired single-junction experiments on emergency priority.', () => import('../../../docs/simulation/performance_comparison.md?raw')],
];

function DetectionReport({ report }) {
  const counts = report.counts;
  const overall = report.boxes?.overall;
  const detections = report.metrics?.detections;
  const classError = counts.per_class_mae;
  const percentage = (value) => value == null ? 'Unavailable' : `${(100 * value).toFixed(1)}%`;
  const created = report.created_at ? new Date(report.created_at) : null;
  return <>
    <div className="panel-heading"><div>
      <h2 className="panel-title">{report.source}</h2>
      <p className="support-text">
        {created && !Number.isNaN(created.valueOf()) ? `Created ${new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(created)} · ` : 'Creation date unavailable · '}
        {counts.frames_reviewed} manually reviewed frames · {report.camera}{report.condition && ` · ${report.condition} traffic`}
      </p></div><span className="tag neutral">Historical validation</span>
    </div>
    <div className="report-kpis">
      <MetricCard label="Mean absolute count error" value={counts.mae?.toFixed(2) ?? 'Unavailable'} description="Vehicles per reviewed frame" />
      <MetricCard label="Box precision" value={percentage(overall?.precision)} description="From manual box review" />
      <MetricCard label="Box recall" value={percentage(overall?.recall)} description="From manual box review" />
    </div>
    <ProcessingMetrics metrics={report.metrics} />
    {overall && <p className="support-text">
      IoU threshold {report.boxes.iou} · {report.boxes.frames} box-annotated frames · {overall.tp} matches · {overall.fp} false positives · {overall.fn} false negatives
    </p>}
    <div className="overflow-x-auto"><table className="data-table">
      <caption>Manual versus YOLO counts · Reviewed region {report.roi_xyxy?.join(', ')} px</caption>
      <thead><tr>{['Frame index', 'Manual count', 'YOLO count', 'Absolute error'].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>{counts.comparisons.map((row) => <tr key={row.frame_index}>
        <th scope="row">{row.frame_index}</th><td>{row.actual_total}</td><td>{row.predicted_total}</td><td>{row.absolute_error}</td>
      </tr>)}</tbody>
    </table></div>
    {classError && <div className="artifact-meta" aria-label="Mean absolute count error by class">
      {Object.entries(vehicleClasses).map(([id, label]) => classError[id] != null && (
        <span key={id}>{label} count MAE · {classError[id].toFixed(2)}</span>
      ))}
    </div>}
    {detections?.class_counts && <div className="mt-4">
      <ClassChart values={detections.class_counts} title="Recorded detections by class" description="All processed frames in this historical report" />
    </div>}
    {detections?.confidence?.bins && <div className="artifact-meta" aria-label="Detection confidence distribution">
      {Object.entries(detections.confidence.bins).map(([range, total]) => <span key={range}>Confidence {range} · {total}</span>)}
    </div>}
  </>;
}

export default function Reports() {
  const [report, setReport] = useState(null);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState('');
  const [document, setDocument] = useState(null);

  useEffect(() => {
    const request = new AbortController();
    getValidation(request.signal).then((data) => {
      if (!request.signal.aborted) setReport(data);
    }).catch((failure) => {
      if (!request.signal.aborted) setError(failure.message);
    });
    return () => request.abort();
  }, [reload]);

  async function open(title, load) {
    setDocument({ title });
    try {
      const { default: text } = await load();
      setDocument((current) => current?.title === title ? { title, text } : current);
    } catch {
      setDocument((current) => current?.title === title ? { title, error: true } : current);
    }
  }

  function saveDocument() {
    const url = URL.createObjectURL(new Blob([document.text], { type: 'text/markdown' }));
    const link = window.document.createElement('a');
    link.download = document.title.toLowerCase().replaceAll(' ', '-') + '.md';
    link.href = url;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="page-stack">
      <div className="page-heading"><div><h1>Model Evaluation &amp; Reports</h1>
        <p>Archived validation and simulation reports from project files. Live MongoDB records are in Run History.</p></div>
        <button className="control secondary" type="button" disabled={!report && !error} onClick={() => {
          setReport(null); setError(''); setReload((value) => value + 1);
        }}>Load latest validation</button></div>
      <section className="surface panel">
        {error ? <p className="inline-error" role="alert">{error}</p>
          : report?.status === 'ready' ? <DetectionReport report={report} />
            : <p className="support-text" role="status">{report ? 'No reviewed validation report is available.' : 'Loading historical validation…'}</p>}
      </section>
      <section>
        <h2 className="panel-title">Project report library</h2>
        <div className="report-library">{archives.map(([title, summary, load]) => (
          <button className="surface report-link" type="button" key={title} onClick={() => open(title, load)}>
            <strong>{title}</strong><span>{summary}</span><small>Read report →</small>
          </button>
        ))}</div>
      </section>
      {document && <section className="surface panel" aria-label="Selected project report">
        <div className="panel-heading"><h2 className="panel-title">{document.title}</h2><div className="artifact-links">
          {document.text && <button className="control secondary" type="button" onClick={saveDocument}>Download Markdown</button>}
          <button className="control secondary" type="button" onClick={() => setDocument(null)}>Close report</button>
        </div></div>
        {document.text ? <pre className="document-body">{document.text}</pre> :
          <p className={document.error ? 'inline-error' : 'support-text'}>{document.error ? 'The document could not be opened.' : 'Loading document…'}</p>}
      </section>}
    </div>
  );
}
