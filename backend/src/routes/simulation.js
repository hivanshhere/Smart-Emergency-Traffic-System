import express, { Router } from 'express';
import { SimulationError } from '../services/simulation.js';

export function createSimulationRouter(simulation) {
  const router = Router();
  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  router.use(express.json({ limit: '4kb' }));
  router.get('/health', async (_request, response) => response.json(await simulation.health()));
  router.get('/status', (_request, response) => response.json(simulation.status()));
  router.get('/state', (_request, response) => response.json(simulation.state()));
  router.get('/results', (_request, response) => response.json(simulation.results()));
  router.post('/start', async (request, response) => response.status(202).json(await simulation.start(request.body)));
  router.post('/stop', async (request, response) => {
    if (!request.body || Object.keys(request.body).length !== 1 || typeof request.body.jobId !== 'string') {
      throw new SimulationError(400, 'Provide the current simulation jobId.');
    }
    response.json(await simulation.stop(request.body.jobId));
  });
  return router;
}
