import { createApp } from './app.js';
import { readServerConfig } from './config/server.js';
import { createRunHistory } from './services/runHistory.js';
import { createSimulationService } from './services/simulation.js';
import { createTrafficService } from './services/traffic.js';

const { host, port } = readServerConfig();

const history = createRunHistory();
const traffic = createTrafficService({ history });
const simulation = createSimulationService({ history });
const app = createApp(traffic, simulation, history);
const storageStartup = history.health().then(({ status, reason }) => {
  console.log(`MongoDB storage ${status}${reason ? ` (${reason})` : ''}.`);
});
const server = app.listen(port, host, () => {
  console.log(`Traffic API listening at http://${host}:${port}`);
});

let closing;
function shutdown() {
  closing ??= (async () => {
    const drained = new Promise((resolve) => server.close(resolve));
    await Promise.all([drained, simulation.shutdown(), storageStartup]);
    await traffic.shutdown();
    await history.close();
  })().catch(() => {
    console.error('The server could not complete a graceful shutdown.');
    process.exitCode = 1;
  });
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
