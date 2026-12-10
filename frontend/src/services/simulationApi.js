import { requestJson } from './trafficApi.js';

const base = '/api/simulation';
export const simulationHealth = (signal) => requestJson(base + '/health', signal, {}, 10_000);
export const simulationStatus = (signal) => requestJson(base + '/status', signal);
export const simulationState = (signal) => requestJson(base + '/state', signal);
export const simulationResults = (signal) => requestJson(base + '/results', signal);

function command(path, data, signal) {
  return requestJson(base + path, signal, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  }, 15_000);
}

export const startSimulation = (settings, signal) => command('/start', settings, signal);
export const stopSimulation = (jobId, signal) => command('/stop', { jobId }, signal);
