import { createApp } from './app.js';
import { readServerConfig } from './config/server.js';
import { createRunHistory } from './services/runHistory.js';
import { createSimulationService } from './services/simulation.js';
import { createTrafficService } from './services/traffic.js';

const { host, port } = readServerConfig();

const history = createRunHistory();
const app = createApp(createTrafficService({ history }), createSimulationService({ history }), history);
const server = app.listen(port, host, () => {
  console.log(`Traffic API listening at http://${host}:${port}`);
});

function shutdown() {
  server.close();
  void app.locals.simulation.shutdown().finally(() => history.close());
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
