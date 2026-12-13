import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, open, readFile, readdir, realpath, rmdir, stat, unlink } from 'node:fs/promises';
import { extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { finished, pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { beginRun, isRunId } from './runHistory.js';
import { readVideoRecords } from './videoRecords.js';
import { createVideoWorker } from './videoWorker.js';

export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
const jobsDir = fileURLToPath(new URL('../../../ai-engine/outputs/jobs/', import.meta.url));
const reportsDir = fileURLToPath(new URL('../../../ai-engine/outputs/validation/reports/', import.meta.url));
const mediaTypes = {
  '.mp4': ['video/mp4'],
  '.mov': ['video/quicktime'],
  '.avi': ['video/x-msvideo', 'video/avi', 'video/msvideo'],
  '.mkv': ['video/x-matroska', 'video/matroska'],
  '.webm': ['video/webm'],
};
const artifacts = {
  preview: ['preview.jpg', 'image/jpeg'],
  video: ['annotated.mp4', 'video/mp4'],
  frames: ['frames.csv', 'text/csv'],
  detections: ['detections.csv', 'text/csv'],
};
const trackingArtifacts = {
  tracks: ['tracks.csv', 'text/csv'],
  crossings: ['crossings.csv', 'text/csv'],
};
const playbackArtifact = ['annotated.webm', 'video/webm'];

export class TrafficError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function validateUpload(request) {
  const lengthHeader = request.get('Content-Length');
  if (!lengthHeader) throw new TrafficError(411, 'Send the recorded video with a Content-Length header.');
  const bytes = Number(lengthHeader);
  if (!Number.isSafeInteger(bytes) || bytes > MAX_UPLOAD_BYTES) {
    throw new TrafficError(413, 'Video exceeds the 100 MiB upload limit.');
  }
  if (bytes < 12) throw new TrafficError(400, 'Select a nonempty recorded video.');

  let source;
  try {
    source = decodeURIComponent(request.get('X-Video-Name') ?? '');
  } catch {
    throw new TrafficError(400, 'Invalid video file name.');
  }
  if (!source || source.length > 255 || /[\\/\u0000-\u001f\u007f]/u.test(source)) {
    throw new TrafficError(400, 'Provide a video file name without a directory.');
  }
  const extension = extname(source).toLowerCase();
  const contentType = request.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase();
  if (!Object.hasOwn(mediaTypes, extension) ||
      (contentType !== 'application/octet-stream' && !mediaTypes[extension].includes(contentType))) {
    throw new TrafficError(415, 'Select an MP4, MOV, AVI, MKV or WebM video.');
  }
  return { source, extension, bytes };
}

function countingLine(request) {
  const orientation = request.get('X-Counting-Line-Orientation');
  const rawPosition = request.get('X-Counting-Line-Position');
  if (orientation === undefined && rawPosition === undefined) return undefined;
  const position = Number(rawPosition ?? '0.5');
  if (!['horizontal', 'vertical'].includes(orientation) || !(position > 0.005 && position < 0.995)) {
    throw new TrafficError(400, 'Select a horizontal or vertical line with a position between 0.005 and 0.995.');
  }
  return { orientation, position };
}

async function hasVideoHeader(path, extension) {
  const file = await open(path, 'r');
  const header = Buffer.alloc(12);
  try {
    const { bytesRead } = await file.read(header, 0, header.length, 0);
    if (bytesRead !== header.length) return false;
  } finally {
    await file.close();
  }
  if (extension === '.avi') {
    return header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'AVI ';
  }
  if (extension === '.mkv' || extension === '.webm') return header.readUInt32BE() === 0x1a45dfa3;
  return ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].includes(header.toString('ascii', 4, 8));
}

function isInside(root, path) {
  const child = relative(root, path);
  return child.length > 0 && child !== '..' && !child.startsWith(`..${sep}`) && !isAbsolute(child);
}

export function createTrafficService({ worker = createVideoWorker(), outputDir = jobsDir, validationDir = reportsDir, history } = {}) {
  const jobs = new Map();
  let busy = false;
  let processing;
  let latest = { status: 'awaiting_data', source: null, observation: null };
  let readiness;
  let readyUntil = 0;
  let checkInFlight;

  async function availability() {
    if (Date.now() < readyUntil) return readiness;
    checkInFlight ??= worker.check().then((report) => {
      readiness = {
        status: 'ready', model: 'YOLO26n', maxUploadBytes: MAX_UPLOAD_BYTES,
        ...(report?.tracking && { tracking: report.tracking }),
      };
      readyUntil = Date.now() + 30_000;
      return readiness;
    }).catch((error) => ({
      status: 'unavailable',
      model: 'YOLO26n',
      maxUploadBytes: MAX_UPLOAD_BYTES,
      error: error.message,
    })).finally(() => { checkInFlight = undefined; });
    return checkInFlight;
  }

  async function processJob(job, input, directory, line, save) {
    let result;
    let failure;
    let artifactMetadata;
    let related;
    try {
      job.runDir = await worker.process(input, directory, line);
    } catch (error) {
      failure = error.message;
    }
    if (!failure) {
      try {
        const metadata = JSON.parse(await readFile(join(job.runDir, 'run.json'), 'utf8'));
        const { observation, frames_processed, frames_read, density_thresholds, metrics, tracking } = metadata;
        if (!observation || !Number.isInteger(frames_processed) || frames_processed <= 0 || (line && !tracking)) {
          throw new Error('Missing job results');
        }
        const availableArtifacts = { ...artifacts, ...(tracking && trackingArtifacts) };
        const files = await Promise.all(Object.values(availableArtifacts).map(([filename]) =>
          stat(join(job.runDir, filename)).catch(() => null)));
        if (files.some((file) => !file?.isFile() || file.size === 0)) {
          throw new TrafficError(500, 'The AI worker produced incomplete outputs.');
        }
        const playbackPath = join(job.runDir, playbackArtifact[0]);
        const playback = await stat(playbackPath).catch(() => null);
        if (playback?.isFile() && playback.size && await hasVideoHeader(playbackPath, '.webm')) {
          availableArtifacts.playback = playbackArtifact;
          files.push(playback);
        }
        const links = Object.fromEntries(Object.keys(availableArtifacts).map((name) => [
          name, `/api/traffic/jobs/${job.id}/artifacts/${name}`,
        ]));
        result = {
          status: 'ready',
          jobId: job.id,
          source: job.source,
          model: 'YOLO26n',
          observation,
          framesProcessed: frames_processed,
          framesRead: frames_read,
          ...(metadata.width && { video: { width: metadata.width, height: metadata.height, fps: metadata.fps } }),
          densityThresholds: density_thresholds,
          ...(metrics && { metrics }),
          ...(tracking && { tracking }),
          artifacts: links,
        };
        artifactMetadata = Object.fromEntries(Object.entries(availableArtifacts).map(([key, [file, mediaType]], index) =>
          [key, { file, mediaType, bytes: files[index].size }]));
        if (save) {
          const { peakDetections, ...records } = await readVideoRecords(job.runDir, result);
          result.peakDetections = peakDetections;
          related = records;
        }
        const { width, height, fps, output_fps, confidence_threshold, image_size, frame_interval } = metadata;
        job.processingSettings = { width, height, fps, output_fps, confidence_threshold, image_size, frame_interval };
      } catch (error) {
        failure = error instanceof TrafficError ? error.message : 'The AI worker did not produce a readable result.';
      }
    }
    await unlink(input).catch(() => {});
    if (save) {
      job.persistence = await save(failure ? { status: 'failed', error: failure } : {
        status: 'completed', data: result, artifactDir: relative(outputDir, job.runDir), artifactMetadata,
        configuration: { ...job.configuration, ...job.processingSettings },
      }, related);
    }
    if (failure) {
      job.status = 'failed';
      job.error = failure;
    } else {
      job.status = 'completed';
      job.result = result;
      latest = result;
    }
  }

  async function submit(request) {
    const { source, extension, bytes } = validateUpload(request);
    const line = countingLine(request);
    if (busy) {
      // Consume the size-checked body so the proxy can relay the response without a socket reset.
      await finished(request.resume(), { cleanup: true });
      throw new TrafficError(409, 'A video is already processing. Wait for it to finish and try again.');
    }
    busy = true;
    let directory;
    let input;
    try {
      const ai = await availability();
      if (ai.status !== 'ready') throw new TrafficError(503, ai.error);
      if (line && ai.tracking?.status !== 'ready') {
        throw new TrafficError(503, ai.tracking?.error ?? 'ByteTrack is unavailable.');
      }
      await mkdir(outputDir, { recursive: true });
      directory = await mkdtemp(join(outputDir, 'job-'));
      input = join(directory, `input${extension}`);
      // HTTP framing bounds the stream by the validated Content-Length.
      const upload = createWriteStream(input, { flags: 'wx' });
      await pipeline(request, upload);
      if (upload.bytesWritten !== bytes) throw new TrafficError(400, 'The video upload was incomplete.');
      if (!(await hasVideoHeader(input, extension))) {
        throw new TrafficError(415, 'The uploaded file does not match a supported video container.');
      }
      const configuration = { sourceBytes: bytes, model: 'YOLO26n', countingLine: line ?? null };
      const job = { id: randomUUID(), status: 'processing', source, configuration };
      const save = await beginRun(history, { id: job.id, kind: 'video', status: job.status, title: source,
        startedAt: new Date(), configuration });
      if (save) job.persistence = { status: 'pending' };
      jobs.set(job.id, job);
      processing = processJob(job, input, directory, line, save).finally(() => { busy = false; });
      return { id: job.id, status: job.status, source };
    } catch (error) {
      if (input) await unlink(input).catch(() => {});
      if (directory) await rmdir(directory).catch(() => {});
      busy = false;
      throw error;
    }
  }

  async function findJob(id) {
    const active = jobs.get(id);
    if (active) return active;
    if (history && isRunId(id)) {
      const saved = await history.find(id);
      if (saved?.kind === 'video') {
        return { status: saved.status, source: saved.title, result: saved.data, archived: true,
          error: saved.error, artifactDir: saved.artifactDir,
          persistence: { status: saved.status === 'persistence_failed' ? 'failed' : 'saved' } };
      }
    }
    throw new TrafficError(404, 'Video job not found.');
  }

  async function completedJob(id) {
    const job = await findJob(id);
    if (job.status !== 'completed') throw new TrafficError(409, job.error ?? 'The video is still processing.');
    return job;
  }

  return {
    availability,
    submit,
    shutdown: () => processing,
    latest: () => latest,
    async validation() {
      const entries = await readdir(validationDir, { withFileTypes: true }).catch((error) => {
        if (error.code === 'ENOENT') return [];
        throw error;
      });
      const latestReport = entries.filter((entry) => entry.isFile() && /^report-[\w-]+\.json$/u.test(entry.name))
        .map((entry) => entry.name).sort().at(-1);
      if (!latestReport) return { status: 'awaiting_data' };
      const report = JSON.parse(await readFile(join(validationDir, latestReport), 'utf8'));
      const stamp = /^report-(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})\d*Z-/.exec(latestReport);
      if (!stamp || report.created_at) return report;
      const [, year, month, day, hour, minute, second] = stamp;
      const createdAt = `${year}-${month}-${day}T${hour}:${minute}:${second}Z`;
      return Number.isFinite(Date.parse(createdAt)) ? { ...report, created_at: createdAt } : report;
    },
    async status(id) {
      const { status, source, error, persistence } = await findJob(id);
      return { id, status, source, error, ...(persistence && { persistence }) };
    },
    async result(id) { return (await completedJob(id)).result; },
    async artifact(id, name) {
      const file = name === 'playback' ? playbackArtifact : Object.hasOwn(artifacts, name) ? artifacts[name]
        : Object.hasOwn(trackingArtifacts, name) ? trackingArtifacts[name] : null;
      if (!file) throw new TrafficError(404, 'Output not found.');
      const { runDir, result, archived, artifactDir } = await completedJob(id);
      if (!Object.hasOwn(result.artifacts, name)) throw new TrafficError(404, 'Output not found.');
      const [filename, contentType] = file;
      if (!archived) return { path: join(runDir, filename), filename, contentType };
      if (typeof artifactDir !== 'string' || isAbsolute(artifactDir)) throw new TrafficError(404, 'Output not found.');
      const target = resolve(outputDir, artifactDir, filename);
      if (!isInside(outputDir, target)) throw new TrafficError(404, 'Output not found.');
      const [root, path] = await Promise.all([realpath(outputDir), realpath(target)])
        .catch(() => { throw new TrafficError(404, 'Output not found.'); });
      if (!isInside(root, path)) throw new TrafficError(404, 'Output not found.');
      return { path, filename, contentType };
    },
  };
}
