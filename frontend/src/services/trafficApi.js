export async function requestJson(path, signal, options = {}, timeout = 5000) {
  const response = await fetch(path, {
    ...options,
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeout)]),
    cache: 'no-store',
  });
  if (!response.ok) {
    const details = await response.json().catch(() => null);
    throw new Error(details?.error || `Local API request failed (${response.status}).`);
  }
  return response.json();
}

export function getHealth(signal) {
  return requestJson('/api/health', signal);
}

export function getHistoryHealth(signal) {
  return requestJson('/api/history/health', signal, {}, 12_000);
}

export function getLatestTraffic(signal) {
  return requestJson('/api/traffic/latest', signal);
}

export function getValidation(signal) {
  return requestJson('/api/traffic/validation', signal);
}

export function getAiHealth(signal) {
  return requestJson('/api/traffic/ai/health', signal, {}, 35_000);
}

export function startVideoJob(file, signal, line) {
  return requestJson('/api/traffic/jobs', signal, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      'X-Video-Name': encodeURIComponent(file.name),
      ...(line && {
        'X-Counting-Line-Orientation': line.orientation,
        'X-Counting-Line-Position': String(line.position),
      }),
    },
    body: file,
  }, 5 * 60_000);
}

export function getVideoJob(id, signal) {
  return requestJson(`/api/traffic/jobs/${encodeURIComponent(id)}`, signal);
}

export function getVideoResult(id, signal) {
  return requestJson(`/api/traffic/jobs/${encodeURIComponent(id)}/results`, signal);
}
