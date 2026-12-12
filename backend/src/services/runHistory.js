import { MongoClient } from 'mongodb';

const unavailable = 'MongoDB run history is unavailable.';

export class HistoryError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function createRunHistory({
  uri = process.env.MONGODB_URI,
  database = process.env.MONGODB_DB?.trim() || 'smart_traffic',
} = {}) {
  const enabled = Boolean(uri?.trim());
  let client;

  function collection() {
    if (!enabled) throw new HistoryError(503, 'Set MONGODB_URI in backend/.env to enable run history.');
    client ??= new MongoClient(uri.trim(), {
      appName: 'smart-traffic-monitor', serverSelectionTimeoutMS: 3000, timeoutMS: 4500,
    });
    return client.db(database).collection('runs');
  }

  async function read(action) {
    try {
      return await action(collection());
    } catch (error) {
      if (error instanceof HistoryError) throw error;
      throw new HistoryError(503, unavailable);
    }
  }

  return {
    enabled,
    async health() {
      if (!enabled) return { status: 'disabled' };
      try {
        await read((runs) => runs.findOne({}, { projection: { _id: 1 } }));
        return { status: 'ready' };
      } catch {
        return { status: 'unavailable' };
      }
    },
    async record({ id, ...run }) {
      if (!enabled) return;
      try {
        await collection().replaceOne({ _id: id }, { _id: id, ...run }, { upsert: true });
      } catch {
        // Keep worker results usable if the database is unavailable. Avoid logging URI details.
        console.warn('Could not save a run to MongoDB.');
      }
    },
    list: () => read((runs) => runs.find({}, {
      projection: { kind: 1, status: 1, title: 1, finishedAt: 1 },
    }).sort({ finishedAt: -1, _id: -1 }).limit(50).toArray()),
    find: (id) => read((runs) => runs.findOne({ _id: id })),
    close: () => client?.close(),
  };
}
