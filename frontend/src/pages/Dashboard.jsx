import { useEffect, useRef, useState } from 'react';
import MetricCard from '../components/MetricCard.jsx';
import TrackingResults from '../components/TrackingResults.jsx';
import SimulationDashboard from './SimulationDashboard.jsx';
import {
  getAiHealth, getHealth, getLatestTraffic, getValidation, getVideoJob, getVideoResult, startVideoJob,
} from '../services/trafficApi.js';

const vehicleClasses = { car: 'Car', motorcycle: 'Motorcycle', bus: 'Bus', truck: 'Truck' };
const densityLabels = { low: 'Low', medium: 'Medium', high: 'High' };
const buttonStyle = 'rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-60';

export default function Dashboard() {
  const [view, setView] = useState('video');
  const [check, setCheck] = useState(0);
  const [connection, setConnection] = useState(null);
  const [file, setFile] = useState(null);
  const [orientation, setOrientation] = useState('horizontal');
  const [linePercent, setLinePercent] = useState('50');
  const [phase, setPhase] = useState('idle');
  const [error, setError] = useState('');
  const [report, setReport] = useState(null);
  const [validation, setValidation] = useState(null);
  const activeJob = useRef(null);
  const loading = connection?.check !== check;
  const busy = phase === 'uploading' || phase === 'processing';
  const trackingReady = connection?.ai?.tracking?.status === 'ready';

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    getValidation(signal).then(
      (value) => { if (!signal.aborted) setValidation(value); },
      () => { if (!signal.aborted) setValidation({ status: 'unavailable' }); },
    );
    Promise.allSettled([getHealth(signal), getAiHealth(signal), getLatestTraffic(signal)])
      .then(([health, ai, traffic]) => {
        if (signal.aborted) return;
        setConnection({
          check,
          apiOnline: health.status === 'fulfilled' && health.value?.status === 'ok',
          ai: ai.status === 'fulfilled' ? ai.value : null,
          aiError: ai.status === 'rejected' ? ai.reason.message : '',
        });
        setReport(traffic.status === 'fulfilled' && traffic.value?.status === 'ready' ? traffic.value : null);
      });
    return () => controller.abort();
  }, [check]);

  useEffect(() => () => activeJob.current?.abort(), []);

  async function processVideo(event) {
    event.preventDefault();
    if (!file || !connection?.ai || activeJob.current) return;
    if (!/\.(mp4|mov|avi|mkv|webm)$/i.test(file.name) || file.size === 0) {
      setError('Select a nonempty MP4, MOV, AVI, MKV or WebM video.');
      return;
    }
    if (file.size > connection.ai.maxUploadBytes) {
      setError('Video exceeds the 100 MiB upload limit.');
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;
    activeJob.current = controller;
    setError('');
    setReport(null);
    setPhase('uploading');
    try {
      const line = trackingReady ? { orientation, position: Number(linePercent) / 100 } : undefined;
      const { id } = await startVideoJob(file, signal, line);
      setPhase('processing');
      while (!signal.aborted) {
        const job = await getVideoJob(id, signal);
        if (job.status === 'failed') throw new Error(job.error || 'Video processing failed.');
        if (job.status === 'completed') {
          setReport(await getVideoResult(id, signal));
          setPhase('completed');
          break;
        }
        await new Promise((resolve) => window.setTimeout(resolve, 1000));
      }
    } catch (failure) {
      if (!signal.aborted) {
        setError(failure.name === 'TimeoutError' ? 'The local API did not respond in time.' : failure.message);
        setPhase('failed');
      }
    } finally {
      activeJob.current = null;
    }
  }

  const apiStatus = loading ? 'Checking API' : connection.apiOnline ? 'API online' : 'API unavailable';
  const progressText = {
    uploading: 'Uploading video…',
    processing: 'YOLO26n is processing the video…',
    completed: 'Analysis complete',
    failed: 'Processing failed',
  }[phase];
  const aiMessage = loading ? 'Checking YOLO26n…' : connection.ai
    ? trackingReady ? 'YOLO26n and ByteTrack ready' : 'YOLO26n ready'
    : connection.apiOnline ? connection.aiError : 'Start the local backend, then refresh status.';

  return (
    <>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
          <a className="font-semibold tracking-tight text-slate-950" href="/">Smart Traffic Monitor</a>
          <span className="flex items-center gap-2 text-sm font-medium text-slate-700" role="status">
            <span aria-hidden="true" className={`size-2 rounded-full ${
              loading ? 'bg-slate-400' : connection.apiOnline ? 'bg-emerald-600' : 'bg-amber-600'
            }`} />
            {apiStatus}
          </span>
        </div>
      </header>

      <nav aria-label="Monitor views" className="mx-auto flex max-w-6xl gap-2 px-5 pt-5 sm:px-8">
        {[['video', 'Video monitoring'], ['sumo', 'SUMO Simulation']].map(([id, label]) => (
          <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${view === id ? 'bg-emerald-900 text-white' : 'text-slate-700 hover:bg-slate-200'}`}>
            {label}
          </button>
        ))}
      </nav>
      {view === 'sumo' && <SimulationDashboard />}
      <main hidden={view !== 'video'} className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Traffic overview</h1>
            <p className="mt-2 text-slate-600">Local recorded-video prototype</p>
          </div>
          <button
            className={buttonStyle}
            type="button"
            disabled={loading || busy}
            onClick={() => {
              setCheck((value) => value + 1);
              setError('');
              setPhase('idle');
            }}
          >
            {loading ? 'Checking…' : 'Refresh status'}
          </button>
        </div>

        <form className="surface mt-7 px-5 py-4 sm:px-6" onSubmit={processVideo}>
          <label className="text-sm font-semibold text-slate-800" htmlFor="traffic-video">Recorded traffic video</label>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <input
              id="traffic-video"
              className="max-w-full rounded-lg text-sm text-slate-700 file:mr-3 file:rounded-lg file:border file:border-slate-300 file:bg-white file:px-3 file:py-2 file:font-semibold"
              type="file"
              accept=".mp4,.mov,.avi,.mkv,.webm"
              disabled={busy}
              onChange={(event) => {
                setFile(event.target.files[0] ?? null);
                setError('');
                setPhase('idle');
              }}
            />
            <button type="submit" className={buttonStyle} disabled={loading || !connection?.ai || !file || busy}>
              {connection?.ai && !trackingReady ? 'Start detection only' : 'Start AI processing'}
            </button>
          </div>
          {trackingReady && (
            <fieldset className="mt-4 flex flex-wrap items-end gap-3" disabled={busy}>
              <legend className="text-sm font-semibold text-slate-800">Counting line</legend>
              <label className="grid gap-1 text-sm text-slate-700">
                Orientation
                <select className="rounded-lg border border-slate-300 px-3 py-2" value={orientation}
                  onChange={(event) => setOrientation(event.target.value)}>
                  <option value="horizontal">Horizontal</option>
                  <option value="vertical">Vertical</option>
                </select>
              </label>
              <label className="grid gap-1 text-sm text-slate-700">
                Position (% from {orientation === 'horizontal' ? 'top' : 'left'})
                <input className="w-40 rounded-lg border border-slate-300 px-3 py-2" type="number"
                  min="1" max="99" step="1" required value={linePercent}
                  onChange={(event) => setLinePercent(event.target.value)} />
              </label>
            </fieldset>
          )}
          {connection?.ai && !trackingReady && (
            <p className="mt-2 text-sm text-amber-800">
              Tracking unavailable. {connection.ai.tracking?.error}
            </p>
          )}
          <p className="mt-2 text-sm text-slate-600" role="status">{progressText ?? aiMessage}</p>
          {error && <p className="mt-2 text-sm font-medium text-red-700" role="alert">{error}</p>}
        </form>

        <TrafficObservations report={report} selectedSource={file?.name} busy={busy} />
        {(report || busy) && (
          <TrackingResults tracking={report?.tracking} artifacts={report?.artifacts} busy={busy}
            vehicleClasses={vehicleClasses} />
        )}
        <ValidationResults report={validation} />
      </main>
    </>
  );
}

export function TrafficObservations({ report, selectedSource, busy }) {
  const observation = report?.observation;
  const source = report?.source ?? selectedSource;

  return (
    <>
      <div className="mt-7 grid gap-4 sm:grid-cols-3">
        <MetricCard label="Visible vehicles" value={observation?.visible_count ?? 'Unavailable'} description="Detections in the preview frame" />
        <MetricCard label="Density proxy" value={densityLabels[observation?.density] ?? 'Unavailable'} description="Prototype estimate based on visible vehicles" />
        <MetricCard label="Source video" value={source ?? 'None'} description="Recorded video for this run" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[2fr_1fr]">
        <section className="surface p-5 sm:p-6" aria-labelledby="observations">
          <h2 id="observations" className="text-lg font-semibold tracking-tight text-slate-950">Frame observations</h2>
          {observation ? (
            <div className="mt-5">
              <figure>
                <img className="w-full rounded-xl bg-slate-100" src={report.artifacts.preview}
                  alt={report.tracking
                    ? 'Traffic frame with vehicle boxes, class, confidence, tracking IDs and a counting line'
                    : 'Traffic frame with vehicle boxes, class and confidence'} />
                <figcaption className="mt-2 text-sm text-slate-600">
                  Peak visible count · Frame {observation.frame_index + 1} at {observation.timestamp_sec.toFixed(2)} s · {report.framesProcessed} frames processed
                </figcaption>
              </figure>
                <ProcessingMetrics metrics={report.metrics} />
              <div className="mt-4 flex flex-wrap gap-4 text-sm font-semibold text-emerald-800">
                <a className="underline" href={report.artifacts.video}>Download annotated video</a>
                <a className="underline" href={report.artifacts.frames}>Frame counts CSV</a>
                <a className="underline" href={report.artifacts.detections}>Detections CSV</a>
              </div>
            </div>
          ) : (
            <div className="mt-5 grid min-h-48 place-items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-8 text-center" aria-live="polite">
              <p className="font-semibold text-slate-800">
                {busy ? 'Frame preview will appear after processing.' : 'No frame observations yet'}
              </p>
            </div>
          )}
        </section>

        <section className="surface p-5 sm:p-6" aria-labelledby="vehicle-classes">
          <h2 id="vehicle-classes" className="text-lg font-semibold tracking-tight text-slate-950">Vehicle classes</h2>
          <ul className="mt-4 divide-y divide-slate-200 text-sm text-slate-700">
            {Object.entries(vehicleClasses).map(([id, label]) => (
              <li className="flex justify-between gap-3 py-3" key={id}>
                <span>{label}</span>
                {observation && (
                  <span>
                    <strong>{observation.counts[id]}</strong>
                    {report.metrics && <span className="ml-2 text-slate-500">({report.metrics.detections.class_counts[id]} across frames)</span>}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

function ProcessingMetrics({ metrics }) {
  if (!metrics?.performance) return null;
  const { performance, density_frame_counts: density } = metrics;
  return (
    <div className="mt-3 space-y-1 text-sm text-slate-600">
      <p>{performance.processing_fps.toFixed(2)} processing FPS · {performance.mean_frame_ms.toFixed(1)} ms per processed frame</p>
      <p>Frame density · {density.low} low · {density.medium} medium · {density.high} high</p>
    </div>
  );
}

export function ValidationResults({ report }) {
  const ready = report?.status === 'ready';
  const counts = report?.counts;
  const scores = report?.boxes?.overall;
  const confidence = report?.metrics?.detections.confidence;
  return (
    <section className="surface mt-4 p-5 sm:p-6" aria-labelledby="validation-results">
      <h2 id="validation-results" className="text-lg font-semibold tracking-tight text-slate-950">Validation results</h2>
      {ready ? (
        <>
          <p className="mt-2 break-words text-sm text-slate-600">
            {report.source} · {report.condition} traffic · {report.camera} · {counts.frames_reviewed} manually reviewed frames
          </p>
          <p className="mt-1 text-sm text-slate-600">
            Reviewed image region (px) {report.roi_xyxy.join(', ')}
          </p>
          <ProcessingMetrics metrics={report.metrics} />
          <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-slate-600">Count MAE</dt>
              <dd className="font-semibold text-slate-900">{counts.mae?.toFixed(2) ?? 'Requires two reviewed frames'}</dd>
            </div>
            <div>
              <dt className="text-slate-600">Box precision</dt>
              <dd className="font-semibold text-slate-900">{scores?.precision != null ? `${(100 * scores.precision).toFixed(1)}%` : 'Unavailable'}</dd>
            </div>
            <div>
              <dt className="text-slate-600">Box recall</dt>
              <dd className="font-semibold text-slate-900">{scores?.recall != null ? `${(100 * scores.recall).toFixed(1)}%` : 'Unavailable'}</dd>
            </div>
          </dl>
          {report.boxes && (
            <p className="mt-2 text-sm text-slate-600">
              IoU {report.boxes.iou} · {report.boxes.frames} box-annotated frames · {scores.tp} matches · {scores.fp} false positives · {scores.fn} false negatives
            </p>
          )}
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-700">
              <thead><tr className="border-b border-slate-200">
                <th scope="col" className="py-2 pr-3">Source frame index</th>
                <th scope="col" className="py-2 pr-3">Manual count</th>
                <th scope="col" className="py-2 pr-3">YOLO count</th>
                <th scope="col" className="py-2">Absolute error</th>
              </tr></thead>
              <tbody>
                {counts.comparisons.map((row) => (
                  <tr className="border-b border-slate-100" key={row.frame_index}>
                    <th scope="row" className="py-2 pr-3 font-medium">{row.frame_index}</th>
                    <td className="py-2 pr-3">{row.actual_total}</td>
                    <td className="py-2 pr-3">{row.predicted_total}</td>
                    <td className="py-2">{row.absolute_error}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {counts.per_class_mae && (
            <p className="mt-3 text-sm text-slate-600">
              Count MAE by class · {Object.entries(vehicleClasses).map(([id, label]) => `${label} ${counts.per_class_mae[id].toFixed(2)}`).join(' · ')}
            </p>
          )}
          {report.metrics?.detections && (
            <p className="mt-2 text-sm text-slate-600">
              Full clip detections · {Object.entries(vehicleClasses).map(([id, label]) => `${label} ${report.metrics.detections.class_counts[id]}`).join(' · ')}
            </p>
          )}
          {confidence?.mean != null && (
            <p className="mt-2 text-sm text-slate-600">
              Confidence distribution · {Object.entries(confidence.bins).map(([range, total]) => `${range} (${total})`).join(' · ')}
            </p>
          )}
        </>
      ) : (
        <p className="mt-2 text-sm text-slate-600">
          {report === null ? 'Loading validation report…' : report.status === 'unavailable'
            ? 'The validation report could not be loaded.' : 'No reviewed validation report is available.'}
        </p>
      )}
    </section>
  );
}
