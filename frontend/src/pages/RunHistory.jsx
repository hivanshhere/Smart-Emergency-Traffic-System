import { useEffect, useRef, useState } from 'react';
import { SimulationState } from '../components/SimulationState.jsx';
import { ProcessingMetrics, vehicleClasses } from '../components/TrafficAnalytics.jsx';
import TrackingResults from '../components/TrackingResults.jsx';
import { getHistoryHealth, requestJson } from '../services/trafficApi.js';

const modes = { fixed_time: 'Fixed-Time Baseline', emergency_priority: 'Emergency Priority' };
const storageMessages = {
  disabled: 'MongoDB is not configured. Set MONGODB_URI in backend/.env and restart the backend.',
  unavailable: 'MongoDB is unavailable. Check the backend connection and Atlas access settings.',
};
const reasonMessages = {
  credentials_placeholder: 'Replace the username and password placeholders in backend/.env, then restart the backend.',
  invalid_uri: 'MongoDB could not read the connection URI. Check backend/.env and restart the backend.',
  authentication_failed: 'Atlas rejected the database credentials. Check the Database Access user and restart the backend.',
  insufficient_permissions: 'The configured database user lacks access to the run collections or indexes.',
  dns_lookup_failed: 'The backend could not resolve the configured MongoDB host.',
  connection_failed: 'The backend could not reach MongoDB. Check Atlas network access and the cluster status.',
};
const statuses = { starting: 'Starting', processing: 'Processing', running: 'Running', stopping: 'Stopping',
  completed: 'Completed', stopped: 'Stopped', failed: 'Failed', interrupted: 'Interrupted',
  persistence_failed: 'Result not saved' };
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const deletableStatuses = new Set(['completed', 'stopped', 'failed', 'persistence_failed']);

function runTitle(run) {
  return run.kind === 'simulation' ? (modes[run.title] ?? run.title) : run.title;
}

function SavedRun({ run }) {
  const { result, snapshot, performance } = run.kind === 'simulation' ? run.data ?? {} : {};
  if (run.kind === 'simulation' && (result || snapshot)) {
    const seed = run.configuration?.seed ?? snapshot?.seed;
    return <>
      <section className="surface panel">
        <h2 className="panel-title">{runTitle(run)} · Seed {seed ?? '—'}</h2>
        <p className="support-text">{statuses[run.status]} · MongoDB</p>
        {run.error && <p className="inline-error" role="alert">{run.error}</p>}
        <div className="artifact-meta">
          {result && <><span>{result.vehicles_arrived} arrived</span><span>{result.vehicles_remaining} remaining</span></>}
          {result?.ambulance?.travel_time_s != null && <span>Simulated ambulance · {result.ambulance.travel_time_s} s</span>}
          {result?.normal_traffic?.mean_waiting_s != null && <span>Mean ordinary vehicle wait · {result.normal_traffic.mean_waiting_s.toFixed(1)} s</span>}
          {result?.normal_traffic?.throughput_veh_h != null && <span>Throughput · {Math.round(result.normal_traffic.throughput_veh_h)} veh/h</span>}
          {performance && <span>Worker wall time · {(performance.workerWallTimeMs / 1000).toFixed(1)} s</span>}
        </div>
      </section>
      {snapshot && <SimulationState snapshot={snapshot} />}
    </>;
  }
  const video = run.data;
  if (!video || run.kind !== 'video') return <section className="surface panel">
    <h2 className="panel-title">{runTitle(run)}</h2>
    <p className="support-text">{statuses[run.status]} · MongoDB</p>
    {run.error && <p className="inline-error" role="alert">{run.error}</p>}
    {run.status === 'interrupted' && <p>The backend stopped updating this run before recording a result.</p>}
  </section>;
  return <>
    <section className="surface panel">
      <h2 className="panel-title">{video.source}</h2>
      <p className="support-text">{video.framesProcessed} processed frames · MongoDB</p>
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
  const [kind, setKind] = useState('');
  const [status, setStatus] = useState('');
  const [target, setTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState(null);
  const dialog = useRef(null);
  const deleteRequest = useRef(null);

  useEffect(() => {
    if (target) dialog.current?.showModal();
  }, [target]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const health = await getHistoryHealth(signal);
        const filter = new URLSearchParams();
        if (kind) filter.set('kind', kind);
        if (status) filter.set('status', status);
        const runs = health.status === 'ready'
          ? (await requestJson(`/api/history/runs?${filter}`, signal, {}, 12_000)).runs : [];
        if (!signal.aborted) setListing({ status: health.status, reason: health.reason, runs });
      } catch {
        if (!signal.aborted) setListing({ status: 'unavailable', runs: [] });
      }
    }
    void load();
    return () => controller.abort();
  }, [refresh, kind, status]);

  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    const { signal } = controller;
    requestJson(`/api/history/runs/${encodeURIComponent(selected)}`, signal, {}, 12_000)
      .then((run) => { if (!signal.aborted && run.id === selected) setDetail({ id: selected, run }); })
      .catch((error) => { if (!signal.aborted) setDetail({ id: selected, error: error.message }); });
    return () => controller.abort();
  }, [selected]);

  const opened = detail?.id === selected ? detail : null;
  function resetSelection() {
    setListing({ status: 'loading', runs: [] });
    setSelected(null);
    setDetail(null);
  }
  async function removeRun() {
    if (!target || deleteRequest.current) return;
    const controller = new AbortController();
    const { id, kind: runKind } = target;
    deleteRequest.current = controller;
    setDeleting(true);
    setNotice(null);
    try {
      const result = await requestJson(`/api/history/runs/${encodeURIComponent(id)}?kind=${encodeURIComponent(runKind)}`,
        controller.signal, { method: 'DELETE' }, 18_000);
      if (!result.deleted || result.id !== id || result.kind !== runKind) throw new Error('Deletion was not confirmed.');
      setListing((current) => ({ ...current, runs: current.runs.filter((run) => run.id !== id) }));
      setSelected((current) => current === id ? null : current);
      setNotice({ message: `Deleted ${runTitle(target)} from MongoDB history.` });
      setRefresh((value) => value + 1);
    } catch (error) {
      setNotice({ error: true, message: error.name === 'TimeoutError' ? 'Deletion could not be confirmed. Refresh history to check the record.' : error.message });
    } finally {
      setDeleting(false);
      deleteRequest.current = null;
      setTarget(null);
    }
  }
  return (
    <div className="page-stack">
      <div className="page-heading">
        <div><h1>Run History</h1><p>Recorded-video jobs and SUMO results saved to MongoDB.</p></div>
        <button className="control secondary" type="button" onClick={() => {
          resetSelection();
          setRefresh((value) => value + 1);
        }}>Refresh history</button>
      </div>
      {notice && <p className={notice.error ? 'inline-error' : 'support-text'} role={notice.error ? 'alert' : 'status'}>{notice.message}</p>}
      <section className="surface panel" aria-label="Saved runs">
        <div className="simulation-form">
          <label>Run type<select value={kind} onChange={(event) => { resetSelection(); setKind(event.target.value); }}>
            <option value="">All runs</option><option value="video">Recorded video</option><option value="simulation">SUMO</option>
          </select></label>
          <label>Status<select value={status} onChange={(event) => { resetSelection(); setStatus(event.target.value); }}>
            <option value="">All statuses</option>
            {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
        </div>
        {listing.status === 'loading' ? <p role="status">Checking MongoDB…</p>
          : listing.status !== 'ready' ? <p role="status">{reasonMessages[listing.reason] ?? storageMessages[listing.status]}</p>
            : listing.runs.length ? <div className="overflow-x-auto"><table className="data-table">
              <caption>Latest MongoDB runs</caption>
              <thead><tr><th scope="col">Run</th><th scope="col">Type</th><th scope="col">Status</th><th scope="col">Date</th><th scope="col">Summary</th><th scope="col">Action</th></tr></thead>
              <tbody>{listing.runs.map((run) => <tr key={run.id}>
                <th scope="row"><button className="control secondary" type="button" aria-pressed={run.id === selected}
                  onClick={() => setSelected(run.id)}>{runTitle(run)}</button></th>
                <td>{run.kind === 'video' ? 'Recorded video' : 'SUMO'}</td>
                <td>{statuses[run.status] ?? run.status}</td>
                <td>{run.finishedAt || run.startedAt ? dateFormat.format(new Date(run.finishedAt ?? run.startedAt)) : '—'}</td>
                <td>{run.summary?.framesProcessed != null ? `${run.summary.framesProcessed} frames`
                  : run.summary?.vehiclesArrived != null ? `${run.summary.vehiclesArrived} arrived` : '—'}</td>
                <td><button type="button" className="control secondary danger-text" disabled={deleting || !deletableStatuses.has(run.status)}
                  title={deletableStatuses.has(run.status) ? undefined : 'Available for finished runs'}
                  aria-label={`Delete ${runTitle(run)} (${run.id})`} onClick={() => setTarget(run)}>Delete</button></td>
              </tr>)}</tbody>
            </table></div> : <p role="status">{kind || status ? 'No runs match these filters.' : 'MongoDB connected. No runs have been saved yet.'}</p>}
      </section>
      {selected && (opened?.run ? <SavedRun run={opened.run} />
        : opened?.error ? <p className="inline-error" role="alert">{opened.error}</p>
          : <p role="status">Loading saved run…</p>)}
      {target && <dialog ref={dialog} className="surface panel history-dialog" aria-labelledby="delete-run-title"
        onCancel={(event) => { event.preventDefault(); if (!deleting) setTarget(null); }}>
        <h2 id="delete-run-title" className="panel-title">Delete this run?</h2>
        <p className="mt-2">{runTitle(target)} · {target.kind === 'video' ? 'Recorded video' : 'SUMO'}</p>
        <p className="support-text">{target.id}</p>
        <p className="mt-2">The record and its linked tracks and events will be permanently removed from MongoDB. Generated files stay on disk.</p>
        <div className="artifact-links">
          <button type="button" className="control secondary" autoFocus disabled={deleting} onClick={() => setTarget(null)}>Cancel</button>
          <button type="button" className="control secondary danger-text" disabled={deleting} onClick={() => void removeRun()}>
            {deleting ? 'Deleting…' : 'Delete run'}
          </button>
        </div>
      </dialog>}
    </div>
  );
}
