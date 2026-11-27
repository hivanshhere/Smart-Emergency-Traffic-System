async function getJson(path, signal) {
  const response = await fetch(path, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  return response.json();
}

export function getHealth(signal) {
  return getJson('/api/health', signal);
}

export function getLatestTraffic(signal) {
  return getJson('/api/traffic/latest', signal);
}
