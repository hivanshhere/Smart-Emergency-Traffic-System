import { Router } from 'express';
import { HistoryError, isRunId } from '../services/runHistory.js';

const kinds = ['video', 'simulation'];
const statuses = ['starting', 'processing', 'running', 'stopping', 'completed', 'stopped', 'failed',
  'interrupted', 'persistence_failed'];

function publicRun({ _id: id, kind, status, title, startedAt, finishedAt, summary, configuration, error }) {
  return { id, kind, status, title, startedAt, finishedAt, source: 'mongodb', summary, configuration, error };
}

export function createHistoryRouter(history) {
  const router = Router();
  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  router.get('/health', async (_request, response) => response.json(await history.health()));
  router.get('/runs', async (request, response) => {
    const { kind, status } = request.query;
    if (kind !== undefined && !kinds.includes(kind) || status !== undefined && !statuses.includes(status)) {
      throw new HistoryError(400, 'Use a supported run type and status.');
    }
    response.json({ runs: (await history.list({ kind, status })).map(publicRun) });
  });
  router.get('/runs/:id', async (request, response) => {
    if (!isRunId(request.params.id)) throw new HistoryError(400, 'Use a valid run ID.');
    const run = await history.find(request.params.id);
    if (!run) throw new HistoryError(404, 'Saved run not found.');
    response.json({ ...publicRun(run), data: run.data });
  });
  router.delete('/runs/:id', async (request, response) => {
    const { id } = request.params;
    const { kind } = request.query;
    if (!isRunId(id)) throw new HistoryError(400, 'Use a valid run ID.');
    if (!kinds.includes(kind)) throw new HistoryError(400, 'Specify the run type as video or simulation.');
    await history.remove(id, kind);
    response.json({ id, kind, deleted: true });
  });
  return router;
}
