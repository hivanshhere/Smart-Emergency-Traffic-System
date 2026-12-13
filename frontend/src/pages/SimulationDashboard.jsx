import { useEffect, useRef, useState } from 'react';
import { SimulationState } from '../components/SimulationState.jsx';
import {
  simulationHealth, simulationResults, simulationState, startSimulation, stopSimulation,
} from '../services/simulationApi.js';

const modes = { fixed_time: 'Fixed-Time Baseline', emergency_priority: 'Emergency Priority' };
const phases = { idle: 'Idle', starting: 'Starting', running: 'Running', stopping: 'Stopping',
  completed: 'Completed', stopped: 'Stopped', failed: 'Failed' };
const activePhases = new Set(['starting', 'running', 'stopping']);
const guiLabels = { opening: 'Opening native SUMO-GUI', connected: 'Native view connected',
  closed: 'Native view closed', failed: 'Native view failed or disconnected' };
export default function SimulationDashboard({ onStatus }) {
  const [health, setHealth] = useState(null);
  const [session, setSession] = useState({ status: 'idle' });
  const [settings, setSettings] = useState({ mode: 'fixed_time', seed: '42', gui: false });
  const [refresh, setRefresh] = useState(0);
  const [pending, setPending] = useState(null);
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);
  const [results, setResults] = useState(null);
  const [resultsError, setResultsError] = useState('');
  const command = useRef(null);
  const currentJob = useRef(null);
  const jobId = session.jobId;
  const active = activePhases.has(session.status);

  useEffect(() => {
    if (session.jobId || health?.ready) onStatus?.(session);
  }, [health, onStatus, session]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([simulationHealth(signal), simulationState(signal)])
      .then(([readiness, state]) => {
        if (signal.aborted) return;
        setHealth(readiness);
        currentJob.current = state.jobId;
        setSession(state);
      })
      .catch((failure) => {
        if (!signal.aborted) {
          setHealth({ ready: false });
          setError(failure.message);
        }
      });
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    if (!jobId || !active) return;
    const controller = new AbortController();
    const { signal } = controller;
    let timer;
    async function poll() {
      try {
        const state = await simulationState(signal);
        if (signal.aborted || currentJob.current !== jobId) return;
        currentJob.current = state.jobId;
        setSession(state);
        setStale(Boolean(state.updatedAt && Date.now() - state.updatedAt > 4000));
        if (!activePhases.has(state.status) || state.jobId !== jobId) return;
      } catch {
        if (signal.aborted || currentJob.current !== jobId) return;
        setStale(true);
      }
      timer = window.setTimeout(poll, 1000);
    }
    void poll();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [jobId, active]);

  useEffect(() => {
    if (!jobId || active) return;
    const controller = new AbortController();
    const { signal } = controller;
    simulationResults(signal)
      .then((data) => { if (!signal.aborted && data.jobId === jobId) setResults(data); })
      .catch(() => { if (!signal.aborted) setResultsError(jobId); });
    return () => controller.abort();
  }, [jobId, active]);

  useEffect(() => () => command.current?.abort(), []);

  async function submit(event) {
    event?.preventDefault();
    if (command.current) return;
    const action = event ? 'start' : 'stop';
    const controller = new AbortController();
    const { signal } = controller;
    command.current = controller;
    setPending(action);
    setError('');
    try {
      if (action === 'start') {
        const next = await startSimulation({ ...settings, seed: Number(settings.seed) }, signal);
        if (signal.aborted) return;
        currentJob.current = next.jobId;
        setStale(false);
        setSession(next);
      } else {
        await stopSimulation(jobId, signal);
      }
    } catch (failure) {
      if (!signal.aborted) setError(failure.message);
    } finally {
      if (!signal.aborted) setPending(null);
      command.current = null;
    }
  }

  const result = jobId && results?.jobId === jobId ? results.result : null;
  const shownSettings = active ? session : settings;
  return (
    <div className="page-stack">
      <div className="page-heading"><div>
        <h1>SUMO Simulation</h1>
        <p>Single-junction traffic and emergency priority</p>
      </div></div>
      <section className="surface panel" aria-label="Simulation controls">
        <div className="panel-heading">
          <h2 className="panel-title">Simulation controls</h2>
          <span className={`tag ${active ? 'good' : session.status === 'failed' ? 'bad' : 'neutral'}`} role="status"><i />{phases[session.status]}</span>
        </div>
        <form onSubmit={submit} className="simulation-form">
          <label>Mode
            <select value={shownSettings.mode} disabled={active || Boolean(pending)}
              onChange={(e) => setSettings({ ...settings, mode: e.target.value })}>
              {Object.entries(modes).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </select>
          </label>
          <label>Seed
            <input type="number" min="0" max="2147483647" step="1" required
              value={shownSettings.seed} disabled={active || Boolean(pending)}
              onChange={(e) => setSettings({ ...settings, seed: e.target.value })} />
          </label>
          <label>Display
            <select value={shownSettings.gui ? 'gui' : 'headless'} disabled={active || Boolean(pending)}
              onChange={(e) => setSettings({ ...settings, gui: e.target.value === 'gui' })}>
              <option value="headless">Headless</option><option value="gui" disabled={!health?.gui}>SUMO-GUI</option>
            </select>
          </label>
          <button type="submit" className="control primary"
            disabled={!health?.ready || active || Boolean(pending)}>{pending === 'start' ? 'Starting…' : 'Start Simulation'}</button>
          {active && <button type="button" className="control secondary" disabled={session.status === 'stopping' || Boolean(pending)}
            onClick={() => submit()}>{pending === 'stop' || session.status === 'stopping' ? 'Stopping…' : 'Stop Simulation'}</button>}
          {!active && <button type="button" className="control secondary" disabled={Boolean(pending)}
            onClick={() => { setHealth(null); setError(''); setRefresh((value) => value + 1); }}>Refresh status</button>}
        </form>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-700" role="status">
          <span>{health === null ? 'Checking SUMO…' : health.ready ? 'SUMO ready' : 'SUMO unavailable'}</span>
          {session.mode && <span>{modes[session.mode]} · Seed {session.seed} · {session.gui ? 'SUMO-GUI' : 'Headless'}</span>}
          {session.guiStatus && <span>{guiLabels[session.guiStatus]}{session.guiStatus === 'connected' && session.guiView ? ` · ${session.guiView}` : ''}</span>}
          {session.time_s != null && <span>Simulation time {session.time_s} s</span>}
          {stale && active && <span className="font-semibold text-amber-800">Live update stale · retrying</span>}
        </div>
        {(settings.gui || session.gui) && <p className="support-text mt-2">SUMO-GUI opens a separate Windows window on the computer running the backend.</p>}
        {(error || session.error) && <p className="inline-error mt-3" role="alert">{error || session.error}</p>}
        {session.persistence?.status === 'failed' && <p className="inline-error mt-3" role="alert">{session.persistence.error}</p>}
        {session.persistence?.status === 'saved' && <p className="support-text mt-3">Run record saved to MongoDB.</p>}
      </section>
      {session.snapshot && <SimulationState snapshot={session.snapshot} />}
      {result && <section className="surface panel" aria-label="Simulation results">
        <h2 className="panel-title">{result.status === 'stopped' ? 'Partial results' : 'Simulation results'}</h2>
        <p className="mt-2 text-sm text-slate-700">{result.vehicles_inserted} inserted · {result.vehicles_arrived} arrived · {result.vehicles_remaining} remaining</p>
        {result.ambulance?.travel_time_s != null && <p className="mt-1 text-sm text-slate-700">Ambulance travel time {result.ambulance.travel_time_s} s</p>}
      </section>}
      {!session.snapshot && !active && !result && <section className="surface panel empty-feature">
        <span className="empty-icon" aria-hidden="true">✛</span>
        <h2>Junction preview</h2><p>Start a SUMO run to see the simulated intersection, traffic signals and ambulance position.</p>
      </section>}
      {jobId && resultsError === jobId && !active && !result && <p className="text-sm text-red-700">Simulation results could not be loaded.</p>}
    </div>
  );
}
