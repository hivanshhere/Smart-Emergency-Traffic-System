import { useEffect, useState } from 'react';
import { SimulationState } from '../components/SimulationState.jsx';
import { ProcessingMetrics, vehicleClasses } from '../components/TrafficAnalytics.jsx';
import TrackingResults from '../components/TrackingResults.jsx';
import { requestJson } from '../services/trafficApi.js';

const modes = { fixed_time: 'Fixed-Time Baseline', emergency_priority: 'Emergency Priority' };
const storageMessages = {
  disabled: 'MongoDB is not configured. Set MONGODB_URI in backend/.env and restart the backend.',
  unavailable: 'MongoDB is unavailable. Check the backend connection and Atlas access settings.',
};
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function runTitle(run) {
  return run.kind === 'simulation' ? (modes[run.title] ?? run.title) : run.title;
}

function SavedRun({ run }) {
  const { result, snapshot } = run.kind === 'simulation' ? run.data : {};
  if (result) {
    return <>
      <section className="surface panel">
        <h2 className="panel-title">{runTitle(run)} · Seed {snapshot?.seed ?? '—'}</h2>
        <p className="support-text">{run.status === 'stopped' ? 'Saved partial result' : 'Saved completed result'}</p>
        <div className="artifact-meta">
          <span>{result.vehicles_arrived} arrived</span>
          <span>{result.vehicles_remaining} remaining</span>
          {result.ambulance?.travel_time_s != null && <span>Simulated ambulance · {result.ambulance.travel_time_s} s</span>}
        </div>
      </section>
      {snapshot && <SimulationState snapshot={snapshot} />}
    </>;
  }
  const video = run.data;
  return <>
    <section className="surface panel">
      <h2 className="panel-title">{video.source}</h2>
      <p className="support-text">{video.framesProcessed} processed frames · Recorded video</p>
      <figure className="video-preview">
        <img src={video.artifacts.preview} alt="Annotated peak frame from the saved video run" />
      </figure>
      <ProcessingMetrics metrics={video.metrics} />
      <div className="artifact-links">
        <a className="control primary" href={video.artifacts.video}>Download annotated video</a>
        <a className="control secondary" href={video.artifacts.frames}>Frame counts CSV</a>
        <a className="control secondary" href={video.artifacts.detections}>Detections CSV</a>
      </div>
    </section>
    {video.tracking && <TrackingResults tracking={video.tracking} artifacts={video.artifacts} vehicleClasses={vehicleClasses} />}
  </>;
}

export default function RunHistory() {
  const [refresh, setRefresh] = useState(0);
  const [listing, setListing] = useState({ status: 'loading', runs: [] });
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const health = await requestJson('/api/history/health', signal, {}, 6500);
        const runs = health.status === 'ready' ? (await requestJson('/api/history/runs', signal, {}, 6500)).runs : [];
        if (!signal.aborted) setListing({ status: health.status, runs });
      } catch {
        if (!signal.aborted) setListing({ status: 'unavailable', runs: [] });
      }
    }
    void load();
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    const { signal } = controller;
    requestJson(`/api/history/runs/${selected}`, signal, {}, 6500)
      .then((run) => { if (!signal.aborted && run.id === selected) setDetail({ id: selected, run }); })
      .catch((error) => { if (!signal.aborted) setDetail({ id: selected, error: error.message }); });
    return () => controller.abort();
  }, [selected]);

  const opened = detail?.id === selected ? detail : null;
  return (
    <div className="page-stack">
      <div className="page-heading">
        <div><h1>Run History</h1><p>Recorded-video jobs and SUMO results saved to MongoDB.</p></div>
        <button className="control secondary" type="button" onClick={() => {
          setListing({ status: 'loading', runs: [] });
          setSelected(null);
          setDetail(null);
          setRefresh((value) => value + 1);
        }}>Refresh history</button>
      </div>
      <section className="surface panel" aria-label="Saved runs">
        {listing.status === 'loading' ? <p role="status">Checking MongoDB…</p>
          : listing.status !== 'ready' ? <p role="status">{storageMessages[listing.status]}</p>
            : listing.runs.length ? <div className="overflow-x-auto"><table className="data-table">
              <caption>Latest saved runs</caption>
              <thead><tr><th scope="col">Run</th><th scope="col">Source</th><th scope="col">Status</th><th scope="col">Saved</th></tr></thead>
              <tbody>{listing.runs.map((run) => <tr key={run.id}>
                <th scope="row"><button className="control secondary" type="button" aria-pressed={run.id === selected}
                  onClick={() => setSelected(run.id)}>{runTitle(run)}</button></th>
                <td>{run.kind === 'video' ? 'Recorded video' : 'SUMO'}</td>
                <td>{run.status}</td>
                <td>{dateFormat.format(new Date(run.finishedAt))}</td>
              </tr>)}</tbody>
            </table></div> : <p role="status">MongoDB connected. No runs have been saved yet.</p>}
      </section>
      {selected && (opened?.run ? <SavedRun run={opened.run} />
        : opened?.error ? <p className="inline-error" role="alert">{opened.error}</p>
          : <p role="status">Loading saved run…</p>)}
    </div>
  );
}
