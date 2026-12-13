import { randomUUID } from 'node:crypto';
import { beginRun } from './runHistory.js';
import { createSimulationWorker, readMessages } from './simulationWorker.js';

export class SimulationError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const modes = new Set(['fixed_time', 'emergency_priority']);
const activeStates = new Set(['starting', 'running', 'stopping']);

export function createSimulationService({
  worker = createSimulationWorker(), startupMs = 30_000, heartbeatMs = 15_000, stopMs = 12_000, history,
} = {}) {
  let job;
  let starting = false;
  let checking;
  let shuttingDown = false;

  function status() {
    if (!job) return { jobId: null, status: 'idle', time_s: null };
    const { jobId, mode, seed, gui, guiStatus, guiView, startedAt, error, updatedAt, status: state, snapshot, persistence } = job;
    return { jobId, mode, seed, gui, startedAt, error, updatedAt, status: state, time_s: snapshot?.time_s ?? null,
      ...(gui && { guiStatus, guiView }), ...(persistence && { persistence }) };
  }

  async function health() {
    checking ??= worker.check().finally(() => { checking = undefined; });
    return { ...await checking, simulation: status() };
  }

  function requestStop(current, failure) {
    if (failure) current.error = failure;
    clearTimeout(current.timer);
    if (current.status === 'stopping') return;
    current.status = 'stopping';
    current.child.stdin.end('{"command":"stop"}\n');
    if (!current.exited && worker.terminate) {
      current.stopTimer = setTimeout(() => {
        current.error ??= 'SUMO did not stop in time. Its worker process was terminated.';
        worker.terminate(current.child);
      }, stopMs + 2000);
      current.stopTimer.unref();
    }
  }

  function watchdog(current, ms, message) {
    clearTimeout(current.timer);
    current.timer = setTimeout(() => requestStop(current, message), ms);
    current.timer.unref();
  }

  async function start(body) {
    if (!body || Object.keys(body).some((key) => !['mode', 'seed', 'gui'].includes(key))
      || !modes.has(body.mode) || !Number.isInteger(body.seed) || body.seed < 0 || body.seed > 2147483647
      || typeof body.gui !== 'boolean') {
      throw new SimulationError(400, 'Provide a supported mode, an integer seed from 0 to 2147483647, and a boolean gui.');
    }
    if (shuttingDown) throw new SimulationError(503, 'The simulation service is shutting down.');
    if (starting || activeStates.has(job?.status)) throw new SimulationError(409, 'A simulation is already active.');
    starting = true;
    try {
      const available = await health();
      if (shuttingDown || !available.ready || (body.gui && !available.gui)) {
        throw new SimulationError(503, 'The requested local SUMO mode is unavailable.');
      }
      const current = {
        ...body, jobId: randomUUID(), startedAt: new Date().toISOString(), status: 'starting',
        snapshot: null, result: null, error: null, updatedAt: null, guiStatus: body.gui ? 'opening' : null,
      };
      const save = await beginRun(history, { id: current.jobId, kind: 'simulation', status: 'starting',
        title: current.mode, startedAt: new Date(current.startedAt), configuration: body },
      () => ({ status: current.status, events: current.snapshot?.events }));
      if (save) current.persistence = { status: 'pending' };
      const workerStart = performance.now();
      let child;
      try {
        if (shuttingDown) throw new Error('Shutdown before launch');
        child = worker.start(current);
      } catch {
        const error = 'The simulation worker could not start.';
        if (save) await save({ status: 'failed', error });
        throw new SimulationError(503, error);
      }
      current.child = child;
      current.closed = new Promise((resolve) => {
        child.once('close', async (code) => {
          clearTimeout(current.timer);
          clearTimeout(current.stopTimer);
          current.exited = true;
          const success = code === 0 && !current.error && ['completed', 'stopped'].includes(current.result?.status);
          const status = success ? current.result.status : 'failed';
          if (current.gui) current.guiStatus = success ? 'closed' : 'failed';
          if (!success) {
            current.error ??= 'The simulation worker exited before reporting a successful finish.';
          }
          if (save) {
            const { artifact_dir: folder, configuration, ...result } = current.result ?? {};
            const artifactDir = typeof folder === 'string' && /^(?:baseline|priority)-[a-z0-9_]+$/.test(folder)
              ? folder : undefined;
            current.persistence = await save({ status, error: current.error,
              configuration: { ...body, ...configuration },
              data: { result: current.result ? result : null, snapshot: current.snapshot,
                performance: { workerWallTimeMs: performance.now() - workerStart } },
              ...(artifactDir && { artifactDir, artifactMetadata: {
                summary: 'summary.json', tripInfo: 'tripinfo.xml', vehicles: 'vehicles.csv',
              } }),
            });
          }
          current.status = status;
          resolve();
        });
      });
      child.once('error', () => { current.error ??= 'The simulation worker could not start.'; });
      readMessages(child.stdout, ({ type, data }) => {
        if (data?.job_id !== current.jobId) return;
        if (type === 'gui' && current.gui && typeof data.view_id === 'string' && data.view_id) {
          current.guiStatus = 'connected';
          current.guiView = data.view_id;
        } else if (type === 'state' && data.mode === current.mode && data.seed === current.seed
          && Number.isFinite(data.time_s) && data.time_s >= (current.snapshot?.time_s ?? 0)
          && typeof data.ambulance?.junction_status === 'string'
          && typeof data.signal?.phase_name === 'string' && data.signal.approaches && data.priority
          && data.geometry?.bounds?.length === 4 && Array.isArray(data.geometry.lanes) && Array.isArray(data.geometry.junction)
          && Array.isArray(data.events)) {
          current.snapshot = data;
          current.updatedAt = Date.now();
          if (current.status !== 'stopping') {
            current.status = 'running';
            watchdog(current, heartbeatMs, 'The simulation stopped sending updates. A graceful stop was requested.');
          }
        } else if (type === 'result' && Number.isFinite(data.simulation_time_s)) {
          current.result = data;
          if (current.child.stdin.writable) current.child.stdin.end();
        } else if (type === 'failure') {
          current.error ??= typeof data.message === 'string' && data.message ? data.message.slice(0, 420)
            : 'The local simulation could not complete.';
        }
      });
      job = current;
      watchdog(current, startupMs, 'The simulation did not start in time. A graceful stop was requested.');
      return status();
    } finally {
      starting = false;
    }
  }

  async function stop(jobId) {
    const current = job;
    if (typeof jobId !== 'string' || current?.jobId !== jobId) {
      throw new SimulationError(409, 'That simulation is no longer the current job.');
    }
    if (!activeStates.has(current.status)) return status();
    requestStop(current);
    let timer;
    try {
      await Promise.race([current.closed, new Promise((_, reject) => {
        timer = setTimeout(() => reject(new SimulationError(504, 'Stop was requested. Still waiting for SUMO to close.')), stopMs);
      })]);
      return status();
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    health, start, status, stop,
    state: () => ({ ...status(), snapshot: job?.snapshot ?? null }),
    results: () => ({ ...status(), result: job && !activeStates.has(job.status) ? job.result : null }),
    async shutdown() {
      shuttingDown = true;
      if (activeStates.has(job?.status)) {
        requestStop(job);
        await job.closed;
      }
    },
  };
}
