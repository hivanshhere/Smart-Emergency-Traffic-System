import { latestTrafficSnapshot } from '../services/traffic.js';

export function getLatestTraffic(_request, response) {
  response.json(latestTrafficSnapshot());
}
