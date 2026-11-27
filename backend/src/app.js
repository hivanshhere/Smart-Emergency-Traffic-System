import express from 'express';
import { trafficRouter } from './routes/traffic.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_request, response) => response.json({ status: 'ok' }));
  app.use('/api/traffic', trafficRouter);
  app.use((_request, response) => response.status(404).json({ error: 'Route not found' }));
  return app;
}
