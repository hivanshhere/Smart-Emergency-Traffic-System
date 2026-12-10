import { createApp } from './app.js';
import { readServerConfig } from './config/server.js';

const { host, port } = readServerConfig();

const app = createApp();
const server = app.listen(port, host, () => {
  console.log(`Traffic API listening at http://${host}:${port}`);
});

function shutdown() {
  server.close();
  void app.locals.simulation.shutdown();
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
