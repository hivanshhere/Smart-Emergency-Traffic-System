import { MongoClient } from 'mongodb';
import { setTimeout as delay } from 'node:timers/promises';

const unavailable = 'MongoDB run storage is unavailable.';
const pending = ['processing', 'starting', 'running', 'stopping'];
const deletable = ['completed', 'stopped', 'failed', 'persistence_failed'];
const leaseMs = 120_000;
const configFields = { projection: { _id: 1, kind: 1, status: 1, schemaVersion: 1 } };

export const isRunId = (id) => typeof id === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id);

export class HistoryError extends Error {
  constructor(status, message, reason) {
    super(message);
    this.status = status;
    this.reason = reason;
  }
}

function reasonFor(error) {
  if (error instanceof HistoryError) return error.reason;
  if (error.name === 'MongoParseError' || error.name === 'MongoInvalidArgumentError') return 'invalid_uri';
  if (error.code === 18 || /authentication failed|bad auth/i.test(error.message)) return 'authentication_failed';
  if (error.code === 13 || error.code === 8000 && /not authorized/i.test(error.message)) return 'insufficient_permissions';
  if (['ENOTFOUND', 'ENODATA', 'EAI_AGAIN'].includes(error.code) || /^query(?:Srv|Txt)\b/i.test(error.message)) {
    return 'dns_lookup_failed';
  }
  if (/Selection|Network|Timeout/.test(error.name)) return 'connection_failed';
  return 'database_operation_failed';
}

function lifecycle(runId, status, recordedAt, error) {
  return { _id: `${runId}:lifecycle:${status}`, runId, type: 'lifecycle', event: status, recordedAt,
    ...(error && { error }) };
}

function simulationEvents(runId, events, offset = 0) {
  const recordedAt = new Date();
  return events.map((event, index) => ({
    _id: `${runId}:simulation:${offset + index}`, runId, type: 'simulation', order: offset + index,
    recordedAt, details: event, event: event.event,
  }));
}

async function insertOnce(collection, records) {
  for (let offset = 0; offset < records.length; offset += 500) {
    const batch = records.slice(offset, offset + 500);
    await collection.bulkWrite(batch.map((record) => ({
      updateOne: { filter: { _id: record._id }, update: { $setOnInsert: record }, upsert: true },
    })), { ordered: false });
  }
}

function currentStatus(run) {
  if (pending.includes(run.status) && run.leaseUntil && run.leaseUntil <= new Date()) return 'interrupted';
  return run.status;
}

export function createRunHistory({
  uri = process.env.MONGODB_URI,
  database = process.env.MONGODB_DB?.trim() || 'smart_traffic',
} = {}) {
  const connectionString = uri?.trim();
  let client;
  let prepared;

  async function connect() {
    if (!connectionString) throw new HistoryError(503, 'Set MONGODB_URI in backend/.env.', 'missing_uri');
    if (/<[^>]+>/.test(connectionString)) {
      throw new HistoryError(503, 'Replace the credential placeholders in backend/.env.', 'credentials_placeholder');
    }
    client ??= new MongoClient(connectionString, {
      appName: 'smart-traffic-monitor', serverSelectionTimeoutMS: 4000, connectTimeoutMS: 4000,
      socketTimeoutMS: 8000, waitQueueTimeoutMS: 4000,
      writeConcern: { w: 'majority' },
    });
    await client.connect();
    const db = client.db(database);
    await db.command({ ping: 1 });
    const names = new Set((await db.listCollections({}, { nameOnly: true, authorizedCollections: true }).toArray())
      .map(({ name }) => name));
    const collections = ['runs', 'vehicle_tracks', 'run_events'];
    // Inspect deployed namespaces and representative existing record shapes before creating indexes.
    for (const name of collections.filter((name) => names.has(name))) {
      await db.collection(name).listIndexes().toArray();
      await db.collection(name).findOne({}, configFields);
    }
    await db.collection('runs').createIndex({ kind: 1, status: 1 }, { name: 'runs_kind_status' });
    await db.collection('vehicle_tracks').createIndex({ runId: 1, trackId: 1 }, { name: 'tracks_run_track' });
    await db.collection('run_events').createIndex({ runId: 1, type: 1, order: 1 }, { name: 'events_run_type_order' });
    return db;
  }

  async function operation(action) {
    prepared ??= connect().catch((error) => { prepared = undefined; throw error; });
    try {
      return await action(await prepared);
    } catch (error) {
      if (error instanceof HistoryError) throw error;
      throw new HistoryError(503, unavailable, reasonFor(error));
    }
  }

  return {
    async health() {
      if (!connectionString) return { status: 'disabled' };
      try {
        await operation(async (db) => {
          await db.command({ ping: 1 });
          await db.collection('runs').findOne({}, configFields);
        });
        return { status: 'ready' };
      } catch (error) {
        return { status: 'unavailable', reason: error.reason };
      }
    },
    begin: ({ id, ...run }) => operation(async (db) => {
      const { startedAt, status } = run;
      await db.collection('runs').updateOne({ _id: id }, {
        $setOnInsert: { _id: id, schemaVersion: 2, ...run, updatedAt: startedAt,
          leaseUntil: new Date(startedAt.getTime() + leaseMs) },
      }, { upsert: true });
      await insertOnce(db.collection('run_events'), [lifecycle(id, status, startedAt)]);
    }),
    pulse: (id, status, events, offset) => operation(async (db) => {
      const now = new Date();
      await insertOnce(db.collection('run_events'), simulationEvents(id, events, offset));
      await db.collection('runs').updateOne({ _id: id, status: { $in: pending } }, {
        $set: { status, updatedAt: now, leaseUntil: new Date(now.getTime() + leaseMs) },
      });
    }),
    record: ({ id, ...run }, { tracks = [], crossings = [] } = {}) => operation(async (db) => {
      const { data, finishedAt, status, error } = run;
      let stored = data;
      const events = [];
      if (run.kind === 'simulation' && data?.snapshot) {
        const { events: steps, ...snapshot } = data.snapshot;
        events.push(...simulationEvents(id, steps));
        stored = { ...data, snapshot };
      }
      if (run.kind === 'video' && data?.tracking) {
        const { recent_crossings: _recent, ...tracking } = data.tracking;
        stored = { ...data, tracking };
      }
      await insertOnce(db.collection('vehicle_tracks'), tracks.map((track) => ({
        ...track, _id: `${id}:${track.trackId}`, runId: id, recordedAt: finishedAt,
      })));
      await insertOnce(db.collection('run_events'), crossings.map((event, order) => ({
        _id: `${id}:crossing:${event.track_id}:${event.direction}`, runId: id, type: 'crossing',
        event: 'line_crossing', order, recordedAt: finishedAt, details: event,
      })));
      await insertOnce(db.collection('run_events'), [...events, lifecycle(id, status, finishedAt, error)]);
      const changes = { ...run, data: stored ?? null, updatedAt: finishedAt };
      const reply = await db.collection('runs').updateOne({ _id: id, schemaVersion: 2 }, {
        $set: changes, $unset: { leaseUntil: '' },
      });
      if (reply.matchedCount !== 1) throw new HistoryError(503, 'The MongoDB run record was not found.');
    }),
    list: ({ kind, status } = {}) => operation((db) => db.collection('runs').aggregate([
      { $match: kind ? { kind } : {} },
      { $set: { sortDate: { $ifNull: ['$finishedAt', '$startedAt'] }, status: { $cond: [
        { $and: [{ $in: ['$status', pending] }, { $ne: [{ $ifNull: ['$leaseUntil', null] }, null] },
          { $lte: ['$leaseUntil', new Date()] }] }, 'interrupted', '$status',
      ] } } },
      ...(status ? [{ $match: { status } }] : []),
      { $sort: { sortDate: -1, _id: -1 } },
      { $limit: 50 },
      { $project: { kind: 1, status: 1, title: 1, startedAt: 1, finishedAt: 1, configuration: 1, error: 1,
        summary: { framesProcessed: '$data.framesProcessed', uniqueCount: '$data.tracking.unique_count',
          crossingCount: '$data.tracking.crossing_count', vehiclesArrived: '$data.result.vehicles_arrived' } } },
    ]).toArray()),
    find: (id) => operation(async (db) => {
      const run = await db.collection('runs').findOne({ _id: id });
      if (!run) return null;
      run.status = currentStatus(run);
      if (run.schemaVersion !== 2) return run;
      if (run.data?.tracking) {
        const latest = await db.collection('run_events').find({ runId: id, type: 'crossing' })
          .sort({ order: -1 }).limit(20).toArray();
        run.data.tracking.recent_crossings = latest.reverse().map(({ details }) => details);
      }
      if (run.data?.snapshot) {
        const events = await db.collection('run_events').find({ runId: id, type: 'simulation' })
          .sort({ order: 1 }).toArray();
        run.data.snapshot.events = events.map(({ details }) => details);
      }
      return run;
    }),
    remove: (id, kind) => operation((db) => client.withSession((session) => session.withTransaction(async () => {
      const runs = db.collection('runs');
      const run = await runs.findOne({ _id: id, kind }, { ...configFields, session });
      if (!run) throw new HistoryError(404, 'Saved run of this type was not found.');
      if (!deletable.includes(run.status)) throw new HistoryError(409, 'Only finished run records can be deleted.');
      const removed = await runs.deleteOne({ _id: id, kind, status: run.status }, { session });
      if (removed.deletedCount !== 1) throw new HistoryError(409, 'The run changed. Refresh history and try again.');
      await db.collection('vehicle_tracks').deleteMany({ runId: id }, { session });
      await db.collection('run_events').deleteMany({ runId: id }, { session });
    }, { writeConcern: { w: 'majority' }, timeoutMS: 12_000 }))),
    close: () => client?.close(),
  };
}

export async function beginRun(history, run, live = () => ({})) {
  if (!history) return null;
  await history.begin(run);
  let offset = 0;
  let pendingWrite;
  const heartbeat = setInterval(() => {
    if (pendingWrite) return;
    const { status = run.status, events = [] } = live();
    pendingWrite = history.pulse(run.id, status, events.slice(offset), offset)
      .then(() => { offset = events.length; })
      .catch(() => { console.warn(`MongoDB checkpoint failed for run ${run.id}.`); })
      .finally(() => { pendingWrite = undefined; });
  }, 20_000);
  heartbeat.unref();

  return async (result, related) => {
    clearInterval(heartbeat);
    await pendingWrite;
    const terminal = { id: run.id, kind: run.kind, finishedAt: new Date(), ...result };
    try {
      await history.record(terminal, related);
    } catch {
      await delay(500);
      try {
        await history.record(terminal, related);
      } catch {
        const error = 'MongoDB did not confirm the save. This result is not available in Run History.';
        console.warn(`MongoDB final save failed for run ${run.id}.`);
        await history.record({ ...terminal, status: 'persistence_failed', data: null, error }).catch(() => {});
        return { status: 'failed', error };
      }
    }
    return { status: 'saved' };
  };
}
