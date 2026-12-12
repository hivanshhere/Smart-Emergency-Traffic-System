import express from 'express';
import { createTrafficRouter } from './routes/traffic.js';
import { createSimulationRouter } from './routes/simulation.js';
import { createHistoryRouter } from './routes/history.js';
import { createTrafficService, TrafficError } from './services/traffic.js';
import { createSimulationService, SimulationError } from './services/simulation.js';
import { HistoryError } from './services/runHistory.js';

export function createApp(traffic = createTrafficService(), simulation = createSimulationService(), history) {
  const app = express();
  app.disable('x-powered-by');
  app.locals.simulation = simulation;

  app.get('/api/health', (_request, response) => response.json({ status: 'ok' }));
  app.use('/api/traffic', createTrafficRouter(traffic));
  app.use('/api/simulation', createSimulationRouter(simulation));
  if (history) app.use('/api/history', createHistoryRouter(history));
  app.use((_request, response) => response.status(404).json({ error: 'Route not found' }));
  app.use((error, _request, response, next) => {
    if (response.headersSent) return next(error);
    if (error instanceof TrafficError || error instanceof SimulationError || error instanceof HistoryError) {
      return response.status(error.status).json({ error: error.message });
    }
    if (error.status === 404) return response.status(404).json({ error: 'Output not found.' });
    if (error.status === 400) return response.status(400).json({ error: 'Invalid request.' });
    if (error.status === 413) return response.status(413).json({ error: 'Request body is too large.' });
    return response.status(500).json({ error: 'The local API could not complete the request.' });
  });
  return app;
}
