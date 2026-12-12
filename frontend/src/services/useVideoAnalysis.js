import { useEffect, useRef, useState } from 'react';
import { getVideoJob, getVideoResult, startVideoJob } from './trafficApi.js';

const empty = { file: null, jobId: null, phase: 'idle', report: null, error: '', persistence: null };
const defaultLine = { orientation: 'horizontal', position: '50' };

function waitForPoll(signal) {
  return new Promise((resolve) => {
    if (signal.aborted) { resolve(); return; }
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', cancel);
      resolve();
    }, 1000);
    function cancel() {
      window.clearTimeout(timer);
      resolve();
    }
    signal.addEventListener('abort', cancel, { once: true });
  });
}

function validVideo(file) {
  return Boolean(file?.size && /\.(mp4|mov|avi|mkv|webm)$/i.test(file.name));
}

export function useVideoAnalysis(ai) {
  const [session, setSession] = useState(empty);
  const [line, setLine] = useState(defaultLine);
  const current = useRef(null);
  useEffect(() => () => current.current?.abort(), []);

  function select(file) {
    current.current?.abort();
    current.current = null;
    if (file && !validVideo(file)) {
      setSession({ ...empty, file, phase: 'failed', error: 'Choose a nonempty MP4, MOV, AVI, MKV or WebM video.' });
      return;
    }
    setSession({ ...empty, file });
  }

  function reset() {
    select(null);
    setLine(defaultLine);
  }

  async function start() {
    const { file } = session;
    if (!validVideo(file) || current.current || ai?.status !== 'ready') return;
    if (file.size > ai.maxUploadBytes) {
      setSession({ ...empty, file, phase: 'failed', error: 'Video exceeds the server upload limit.' });
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    current.current = controller;
    setSession({ ...empty, file, phase: 'uploading' });
    try {
      const countingLine = ai.tracking?.status === 'ready'
        ? { orientation: line.orientation, position: Number(line.position) / 100 }
        : undefined;
      const { id } = await startVideoJob(file, signal, countingLine);
      if (signal.aborted) return;
      if (!id) throw new Error('The local API did not return a video job ID.');
      setSession({ ...empty, file, jobId: id, phase: 'processing' });
      while (!signal.aborted) {
        const job = await getVideoJob(id, signal);
        if (signal.aborted) return;
        if (job.id !== id) throw new Error('The local API returned a different video job.');
        if (job.persistence) setSession((previous) => ({ ...previous, persistence: job.persistence }));
        if (job.status === 'failed') throw new Error(job.error || 'Video processing failed.');
        if (job.status === 'completed') {
          const report = await getVideoResult(id, signal);
          if (signal.aborted) return;
          if (report.jobId !== id) throw new Error('The result did not match this video job.');
          setSession({ ...empty, file, jobId: id, report, phase: 'completed', persistence: job.persistence });
          return;
        }
        await waitForPoll(signal);
      }
    } catch (failure) {
      if (!signal.aborted) {
        const error = failure.name === 'TimeoutError' ? 'The local API did not respond in time.' : failure.message;
        setSession((previous) => ({ ...previous, phase: 'failed', report: null, error }));
      }
    } finally {
      if (current.current === controller) current.current = null;
    }
  }

  const busy = ['uploading', 'processing'].includes(session.phase);
  return { session, line, setLine, select, reset, start, canStart: ai?.status === 'ready' && validVideo(session.file), busy };
}
