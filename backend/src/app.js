import express from 'express';
import { createTrafficRouter } from './routes/traffic.js';
import { createTrafficService, TrafficError } from './services/traffic.js';

export function createApp(traffic = createTrafficService()) {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_request, response) => response.json({ status: 'ok' }));
  app.use('/api/traffic', createTrafficRouter(traffic));
  app.use((_request, response) => response.status(404).json({ error: 'Route not found' }));
  app.use((error, _request, response, next) => {
    if (response.headersSent) return next(error);
    if (error instanceof TrafficError) return response.status(error.status).json({ error: error.message });
    if (error.status === 404) return response.status(404).json({ error: 'Output not found.' });
    if (error.status === 400) return response.status(400).json({ error: 'Invalid request.' });
    return response.status(500).json({ error: 'The local API could not complete the request.' });
  });
  return app;
}
