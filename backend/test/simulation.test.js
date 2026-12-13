import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { createApp } from '../src/app.js';
import { createRunHistory } from '../src/services/runHistory.js';
import { createSimulationService } from '../src/services/simulation.js';

const settings = { mode: 'fixed_time', seed: 42, gui: false };

function fixture() {
  const launched = [];
  return {
    launched,
    worker: {
      async check() { return { sumo: true, gui: true, controller: true, ready: true }; },
      start(options) {
        const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stdin: new PassThrough() });
        const send = (type, data) => child.stdout.write(JSON.stringify({ type, data: { job_id: options.jobId, ...data } }) + '\n');
        launched.push({ options, child, send });
        return child;
      },
    },
  };
}

async function waitFor(check) {
  for (let n = 0; n < 100; n++) {
    if (check()) return;
    await delay(10);
  }
  assert.fail('Expected state was not reached');
}

test('simulation routes validate requests and expose live state and a graceful stop', async (t) => {
  const { worker, launched } = fixture();
  const started = [];
  const saved = [];
  const history = {
    async begin(run) { started.push(structuredClone(run)); },
    async record(run) { saved.push(structuredClone(run)); },
  };
  const service = createSimulationService({ worker, history });
  const server = createApp(undefined, service).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/api/simulation`;
  const get = (path) => fetch(url + path).then((r) => r.json());
  const post = (path, body) => fetch(url + path, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  assert.equal((await get('/health')).ready, true);
  assert.equal((await get('/status')).status, 'idle');
  assert.equal((await post('/start', { ...settings, config: 'other' })).status, 400);
  assert.equal((await post('/start', { ...settings, seed: '42' })).status, 400);
  const start = await post('/start', settings);
  assert.equal(start.status, 202);
  const { jobId, status } = await start.json();
  assert.equal(status, 'starting');
  assert.equal(started[0].id, jobId);
  assert.deepEqual(started[0].configuration, settings);
  assert.equal((await post('/start', settings)).status, 409);
  assert.equal((await post('/stop', { jobId: 'previous' })).status, 409);
  const { child, send } = launched[0];
  child.stdout.write('invalid worker line\n');
  const record = JSON.stringify({ type: 'state', data: {
    job_id: jobId, mode: settings.mode, seed: 42, time_s: 12,
    ambulance: { junction_status: 'not_departed' }, signal: { approaches: {}, phase_name: 'N_green' },
    geometry: { bounds: [0, 0, 400, 400], lanes: [], junction: [] }, priority: {}, events: [],
  } });
  child.stdout.write(record.slice(0, 13));
  assert.equal((await get('/status')).status, 'starting');
  child.stdout.write(record.slice(13) + '\n');
  assert.equal((await get('/state')).snapshot.time_s, 12);
  child.stdin.once('data', (chunk) => {
    assert.deepEqual(JSON.parse(chunk), { command: 'stop' });
    send('result', { status: 'stopped', simulation_time_s: 12, vehicles_arrived: 0 });
    child.emit('close', 0);
  });
  assert.equal((await (await post('/stop', { jobId })).json()).status, 'stopped');
  assert.equal((await get('/results')).result.vehicles_arrived, 0);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].id, jobId);
  assert.equal(saved[0].kind, 'simulation');
  assert.equal(saved[0].status, 'stopped');
  assert.equal((await get('/status')).persistence.status, 'saved');
  assert.equal(saved[0].data.snapshot.time_s, 12);
  assert.equal(saved[0].data.result.vehicles_arrived, 0);
});

test('startup watchdog requests a stop and keeps ownership until the worker exits', async () => {
  const { worker, launched } = fixture();
  const service = createSimulationService({ worker, startupMs: 20, stopMs: 10 });
  const { jobId } = await service.start(settings);
  await waitFor(() => service.status().status === 'stopping');
  await assert.rejects(service.stop(jobId), { status: 504 });
  await assert.rejects(service.start(settings), { status: 409 });
  launched[0].child.emit('close', 1);
  assert.equal(service.status().status, 'failed');
  assert.match(service.status().error, /did not start in time/);
  assert.equal(service.results().result, null);
});

test('exit without a terminal report fails and a subsequent run clears old state', async () => {
  const { worker, launched } = fixture();
  const service = createSimulationService({ worker });
  const first = await service.start(settings);
  launched[0].child.emit('error', new Error('private runtime failure details'));
  launched[0].child.emit('close', 1);
  assert.equal(service.status().status, 'failed');
  assert.equal(service.status().error, 'The simulation worker could not start.');
  const second = await service.start({ ...settings, mode: 'emergency_priority', gui: true });
  assert.notEqual(second.jobId, first.jobId);
  assert.equal(service.state().snapshot, null);
  const { send, child } = launched[1];
  assert.equal(service.status().guiStatus, 'opening');
  send('gui', { view_id: 'View #0' });
  await waitFor(() => service.status().guiStatus === 'connected');
  send('result', { status: 'completed', simulation_time_s: 768 });
  child.emit('close', 0);
  assert.equal(service.results().status, 'completed');
  assert.equal(service.status().guiStatus, 'closed');
});

test('an unavailable database rejects new simulations before launching SUMO', async () => {
  const { worker, launched } = fixture();
  const service = createSimulationService({ worker, history: createRunHistory({ uri: '' }) });
  await assert.rejects(service.start(settings), { status: 503 });
  assert.equal(launched.length, 0);
  assert.equal(service.status().status, 'idle');
});

test('an unconfirmed save remains visible independently of the SUMO result', async () => {
  const { worker, launched } = fixture();
  const writes = [];
  const history = {
    async begin() {},
    async record(run) {
      writes.push(run);
      if (run.status === 'completed') throw new Error('Database not available');
    },
  };
  const service = createSimulationService({ worker, history });
  const { jobId } = await service.start(settings);
  const { send, child } = launched[0];
  send('result', { status: 'completed', simulation_time_s: 768 });
  child.emit('close', 0);
  await waitFor(() => service.status().status === 'completed');
  assert.equal(service.status().persistence.status, 'failed');
  assert.equal(service.results().result.status, 'completed');
  assert.deepEqual(writes.map(({ id }) => id), [jobId, jobId, jobId]);
  assert.deepEqual(writes.map(({ status }) => status), ['completed', 'completed', 'persistence_failed']);
});
