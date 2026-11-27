import { createApp } from './app.js';
import { readServerConfig } from './config/server.js';

const { host, port } = readServerConfig();

createApp().listen(port, host, () => {
  console.log(`Traffic API listening at http://${host}:${port}`);
});
