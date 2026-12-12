import { Router } from 'express';
import { HistoryError } from '../services/runHistory.js';

const runId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function publicRun({ _id: id, kind, status, title, finishedAt }) {
  return { id, kind, status, title, finishedAt };
}

export function createHistoryRouter(history) {
  const router = Router();
  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  router.get('/health', async (_request, response) => response.json(await history.health()));
  router.get('/runs', async (_request, response) => {
    response.json({ runs: (await history.list()).map(publicRun) });
  });
  router.get('/runs/:id', async (request, response) => {
    const run = runId.test(request.params.id) ? await history.find(request.params.id) : null;
    if (!run) throw new HistoryError(404, 'Saved run not found.');
    response.json({ ...publicRun(run), data: run.data });
  });
  return router;
}
