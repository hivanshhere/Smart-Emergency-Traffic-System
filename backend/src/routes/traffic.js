import { Router } from 'express';
import { createTrafficController } from '../controllers/traffic.js';

export function createTrafficRouter(traffic) {
  const router = Router();
  const controller = createTrafficController(traffic);
  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    response.set('X-Content-Type-Options', 'nosniff');
    next();
  });
  router.get('/latest', controller.latest);
  router.get('/validation', controller.validation);
  router.get('/ai/health', controller.availability);
  router.post('/jobs', controller.submit);
  router.get('/jobs/:id', controller.status);
  router.get('/jobs/:id/results', controller.result);
  router.get('/jobs/:id/artifacts/:name', controller.artifact);
  return router;
}
