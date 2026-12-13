import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, mkdtemp, readdir, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { createApp } from '../src/app.js';
import { createRunHistory } from '../src/services/runHistory.js';
import { createTrafficService, MAX_UPLOAD_BYTES } from '../src/services/traffic.js';

async function startServer(context, app) {
  const server = app.listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}`;
}

test('local REST API', async (context) => {
  const baseUrl = await startServer(context, createApp());

  await context.test('health endpoint reports the API is available', async () => {
    const response = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(5000) });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: 'ok' });
  });

  await context.test('traffic endpoint returns an explicit empty state', async () => {
    const response = await fetch(`${baseUrl}/api/traffic/latest`, { signal: AbortSignal.timeout(5000) });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: 'awaiting_data', source: null, observation: null });
  });
});

test('MongoDB history shows disabled without blocking the API', async (context) => {
  const history = createRunHistory({ uri: '' });
  const baseUrl = await startServer(context, createApp(undefined, undefined, history));
  assert.deepEqual(await fetch(baseUrl + '/api/history/health').then((reply) => reply.json()), { status: 'disabled' });
  assert.equal((await fetch(baseUrl + '/api/history/runs')).status, 503);
  assert.equal((await fetch(baseUrl + '/api/history/runs/00000000-0000-0000-0000-000000000000?kind=video', { method: 'DELETE' })).status, 503);
  assert.equal((await fetch(baseUrl + '/api/health')).status, 200);
});

test('history reports invalid or unreachable database configuration without leaking it', async () => {
  const configurations = [
    ['mongodb+srv://<db_username>:<db_password>@example.invalid/', 'credentials_placeholder'],
    ['http://example.invalid', 'invalid_uri'],
    ['mongodb://127.0.0.1:1/?directConnection=true', 'connection_failed'],
  ];
  for (const [uri, reason] of configurations) {
    const history = createRunHistory({ uri });
    try {
      assert.deepEqual(await history.health(), { status: 'unavailable', reason });
      await assert.rejects(history.list(), { status: 503 });
    } finally {
      await history.close();
    }
  }
});

test('video jobs validate uploads and expose the observation and fixed artifacts', async (context) => {
  const outputDir = await mkdtemp(join(tmpdir(), 'traffic-api-test-'));
  const gate = Promise.withResolvers();
  const saved = new Map();
  const relations = new Map();
  const history = {
    async begin({ id, ...run }) { saved.set(id, structuredClone({ _id: id, ...run })); },
    async record({ id, ...run }, related) {
      saved.set(id, structuredClone({ ...saved.get(id), ...run }));
      relations.set(id, related);
    },
    async list() { return [...saved.values()]; },
    async find(id) { return saved.get(id) ?? null; },
  };
  const observation = {
    frame_index: 0, timestamp_sec: 0, visible_count: 1,
    counts: { car: 1, motorcycle: 0, bus: 0, truck: 0 }, density: 'low',
  };
  const worker = {
    async check() { return { tracking: { status: 'ready' } }; },
    async process(_input, directory, line) {
      await gate.promise;
      const runDir = join(directory, 'run-test');
      await mkdir(runDir);
      await writeFile(join(runDir, 'preview.jpg'), 'test preview');
      await writeFile(join(runDir, 'annotated.mp4'), 'test video');
      if (line) await writeFile(join(runDir, 'annotated.webm'), Buffer.from('1a45dfa30000000000000000', 'hex'));
      await writeFile(join(runDir, 'frames.csv'), 'test frames');
      const columns = 'frame_index,timestamp_sec,class,confidence,x1,y1,x2,y2';
      await writeFile(join(runDir, 'detections.csv'), `${columns}\n0,0,car,0.8,1,2,3,4\n`);
      if (line) {
        await writeFile(join(runDir, 'crossings.csv'), 'track_id,vehicle_class,direction,frame_index,timestamp_sec\n1,car,left,0,0\n');
        if (line.position !== 0.25) await writeFile(join(runDir, 'tracks.csv'), `${columns},track_id,direction\n0,0,car,0.8,1,2,3,4,1,left\n`);
      }
      await writeFile(join(runDir, 'run.json'), JSON.stringify({
        observation, frames_processed: 1, frames_read: 1, density_thresholds: { low_max: 5, medium_max: 15 },
        ...(line && { tracking: { line, unique_count: 1, crossing_count: 1 } }),
      }));
      return runDir;
    },
  };
  context.after(async () => {
    gate.resolve();
    for (const job of await readdir(outputDir)) {
      const directory = join(outputDir, job);
      const runDir = join(directory, 'run-test');
      for (const file of await readdir(runDir).catch(() => [])) await unlink(join(runDir, file));
      await rmdir(runDir).catch(() => {});
      await rmdir(directory).catch(() => {});
    }
    await rmdir(outputDir).catch(() => {});
  });

  const baseUrl = await startServer(context, createApp(createTrafficService({ worker, outputDir, history }), undefined, history));
  const trafficUrl = `${baseUrl}/api/traffic`;
  const validHeader = Buffer.from('00000014667479706d703432', 'hex');
  const upload = (name, body = validHeader, type = 'video/mp4', lineHeaders = {}) => fetch(`${trafficUrl}/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': type, 'X-Video-Name': encodeURIComponent(name), ...lineHeaders },
    body,
    signal: AbortSignal.timeout(5000),
  });

  const health = await fetch(`${trafficUrl}/ai/health`);
  assert.deepEqual(await health.json(), {
    status: 'ready', model: 'YOLO26n', maxUploadBytes: MAX_UPLOAD_BYTES, tracking: { status: 'ready' },
  });
  assert.equal((await upload('../secret.mp4')).status, 400);
  assert.equal((await upload('traffic.txt')).status, 415);
  assert.equal((await upload('traffic.mp4', validHeader, 'text/plain')).status, 415);
  assert.equal((await upload('traffic.mp4', Buffer.alloc(12))).status, 415);

  const response = await upload('Recorded traffic.mp4');
  assert.equal(response.status, 202);
  const job = await response.json();
  assert.equal(job.status, 'processing');
  assert.equal(job.source, 'Recorded traffic.mp4');
  assert.equal(saved.get(job.id).status, 'processing');
  const jobUrl = `${baseUrl}${response.headers.get('Location')}`;
  assert.equal((await upload('another.mp4')).status, 409);
  assert.equal((await fetch(`${jobUrl}/results`)).status, 409);
  assert.equal((await fetch(`${trafficUrl}/jobs/unknown`)).status, 404);
  gate.resolve();

  let status;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    status = await fetch(jobUrl).then((reply) => reply.json());
    if (status.status !== 'processing') break;
    await delay(20);
  }
  assert.equal(status.status, 'completed');
  assert.equal(status.persistence.status, 'saved');
  const result = await fetch(`${jobUrl}/results`).then((reply) => reply.json());
  assert.deepEqual(result.observation, observation);
  assert.equal(result.peakDetections[0].vehicleClass, 'car');
  assert.equal(result.source, job.source);
  assert.deepEqual(await fetch(`${trafficUrl}/latest`).then((reply) => reply.json()), result);
  const preview = await fetch(`${baseUrl}${result.artifacts.preview}`);
  assert.equal(preview.headers.get('Content-Type'), 'image/jpeg');
  assert.equal(await preview.text(), 'test preview');
  assert.equal((await fetch(`${jobUrl}/artifacts/run.json`)).status, 404);
  assert.equal((await fetch(`${jobUrl}/artifacts/crossings`)).status, 404);
  assert.equal((await upload('traffic.mp4', validHeader, 'video/mp4', {
    'X-Counting-Line-Orientation': 'horizontal', 'X-Counting-Line-Position': 'NaN',
  })).status, 400);

  const tracked = await upload('Tracked.mp4', validHeader, 'video/mp4', {
    'X-Counting-Line-Orientation': 'vertical', 'X-Counting-Line-Position': '0.65',
  });
  assert.equal(tracked.status, 202);
  const trackedUrl = `${baseUrl}${tracked.headers.get('Location')}`;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    status = await fetch(trackedUrl).then((reply) => reply.json());
    if (status.status !== 'processing') break;
    await delay(20);
  }
  assert.equal(status.status, 'completed');
  const trackedResult = await fetch(`${trackedUrl}/results`).then((reply) => reply.json());
  assert.deepEqual(trackedResult.tracking, {
    line: { orientation: 'vertical', position: 0.65 }, unique_count: 1, crossing_count: 1,
  });
  const crossings = await fetch(`${baseUrl}${trackedResult.artifacts.crossings}`);
  assert.equal(crossings.status, 200);
  const crossingContent = 'track_id,vehicle_class,direction,frame_index,timestamp_sec\n1,car,left,0,0\n';
  assert.equal(await crossings.text(), crossingContent);
  const playback = await fetch(`${baseUrl}${trackedResult.artifacts.playback}`, { headers: { Range: 'bytes=0-3' } });
  assert.equal(playback.status, 206);
  assert.match(playback.headers.get('Content-Type'), /^video\/webm/);
  assert.equal(playback.headers.get('Content-Disposition'), null);
  assert.equal(Buffer.from(await playback.arrayBuffer()).toString('hex'), '1a45dfa3');
  assert.equal(relations.get(trackedResult.jobId).tracks[0].trackId, 1);
  assert.equal(relations.get(trackedResult.jobId).crossings[0].direction, 'left');

  const partial = await upload('Incomplete output.mp4', validHeader, 'video/mp4', {
    'X-Counting-Line-Orientation': 'vertical', 'X-Counting-Line-Position': '0.25',
  });
  assert.equal(partial.status, 202);
  const partialUrl = `${baseUrl}${partial.headers.get('Location')}`;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    status = await fetch(partialUrl).then((reply) => reply.json());
    if (status.status !== 'processing') break;
    await delay(20);
  }
  assert.equal(status.status, 'failed');
  assert.match(status.error, /incomplete.*outputs/i);
  assert.equal((await fetch(`${partialUrl}/results`)).status, 409);
  assert.deepEqual(await fetch(`${trafficUrl}/latest`).then((reply) => reply.json()), trackedResult);
  assert.equal(saved.size, 3);
  assert.equal(saved.get(status.id).status, 'failed');

  // A fresh service has no in-memory video jobs. Metadata and artifact links use the saved record.
  const restarted = await startServer(context, createApp(createTrafficService({ worker, outputDir, history }), undefined, history));
  const archived = await fetch(`${restarted}/api/history/runs/${trackedResult.jobId}`).then((reply) => reply.json());
  assert.deepEqual(archived.data, trackedResult);
  assert.equal(archived.artifactDir, undefined);
  assert.equal((await fetch(`${restarted}/api/history/runs`).then((reply) => reply.json())).runs.length, 3);
  assert.equal(await fetch(restarted + archived.data.artifacts.crossings).then((reply) => reply.text()), crossingContent);
  saved.get(trackedResult.jobId).artifactDir = '..';
  assert.equal((await fetch(restarted + archived.data.artifacts.crossings)).status, 404);
});
