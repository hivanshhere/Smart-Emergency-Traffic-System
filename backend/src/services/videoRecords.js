import { createReadStream } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

const detectionFields = 'frame_index,timestamp_sec,class,confidence,x1,y1,x2,y2';
const crossingFields = 'track_id,vehicle_class,direction,frame_index,timestamp_sec';
const labels = new Set(['car', 'motorcycle', 'bus', 'truck']);
const directions = new Set(['up', 'down', 'left', 'right']);

async function* rows(path, header) {
  const input = createReadStream(path);
  const file = createInterface({ input, crlfDelay: Infinity });
  let initial = true;
  try {
    for await (const line of file) {
      if (initial) {
        initial = false;
        if (line !== header) throw new Error('Unexpected video CSV columns.');
      } else {
        const values = line.split(',');
        if (values.length !== header.split(',').length) throw new Error('Unexpected video CSV row.');
        yield values;
      }
    }
    if (initial) throw new Error('Missing video CSV header.');
  } finally {
    file.close();
    input.destroy();
  }
}

function detection([frame, time, vehicleClass, confidence, ...box]) {
  const numbers = [frame, time, confidence, ...box.slice(0, 4)].map(Number);
  const [frameIndex, timestampSeconds, score, ...xyxy] = numbers;
  if (numbers.some((number) => !Number.isFinite(number)) || !labels.has(vehicleClass)) {
    throw new Error('Invalid vehicle detection in video CSV.');
  }
  return { frameIndex, timestampSeconds, vehicleClass, confidence: score, xyxy };
}

export async function readVideoRecords(runDir, result) {
  const peakDetections = [];
  for await (const fields of rows(join(runDir, 'detections.csv'), detectionFields)) {
    const frame = Number(fields[0]);
    if (frame > result.observation.frame_index) break;
    if (frame === result.observation.frame_index) peakDetections.push(detection(fields));
  }
  if (!result.tracking) return { peakDetections, tracks: [], crossings: [] };

  const tracks = new Map();
  for await (const fields of rows(join(runDir, 'tracks.csv'), `${detectionFields},track_id,direction`)) {
    const sample = detection(fields);
    const id = Number(fields[8]);
    if (!Number.isSafeInteger(id) || id < 0) throw new Error('Invalid ByteTrack ID.');
    const track = tracks.get(id) ?? { trackId: id, classes: new Map(), observations: 0, first: sample, last: sample };
    track.classes.set(sample.vehicleClass, (track.classes.get(sample.vehicleClass) ?? 0) + 1);
    track.observations++;
    track.last = sample;
    tracks.set(id, track);
  }

  const crossings = [];
  const seen = new Set();
  for await (const [id, vehicleClass, direction, frame, time] of rows(join(runDir, 'crossings.csv'), crossingFields)) {
    const trackId = Number(id);
    const frameIndex = Number(frame);
    const timestamp = Number(time);
    const key = `${trackId}:${direction}`;
    if (!tracks.has(trackId) || !labels.has(vehicleClass) || !directions.has(direction) || seen.has(key)
        || !Number.isSafeInteger(frameIndex) || !Number.isFinite(timestamp)) {
      throw new Error('Invalid or repeated line crossing in video CSV.');
    }
    seen.add(key);
    crossings.push({ track_id: trackId, vehicle_class: vehicleClass, direction, frame_index: frameIndex, timestamp_sec: timestamp });
  }
  if (tracks.size !== result.tracking.unique_count || crossings.length !== result.tracking.crossing_count) {
    throw new Error('Video track or crossing totals do not match the worker summary.');
  }

  return {
    peakDetections, crossings,
    tracks: [...tracks.values()].map(({ classes, ...track }) => ({ ...track,
      vehicleClass: [...classes].sort((a, b) => b[1] - a[1])[0][0],
    })),
  };
}
