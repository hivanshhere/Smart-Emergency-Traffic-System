import { useRef, useState } from 'react';
import { ProcessingMetrics, phaseLabels } from '../components/TrafficAnalytics.jsx';

const accepted = '.mp4,.mov,.avi,.mkv,.webm';

export default function VideoAnalysis({ analysis, ai, onTracking }) {
  const { session, line, setLine, busy, canStart, select, reset, start } = analysis;
  const { file, report, phase, error, persistence } = session;
  const { orientation, position } = line;
  const [dragging, setDragging] = useState(false);
  const picker = useRef(null);
  const ready = ai?.status === 'ready';
  const tracking = ai?.tracking?.status === 'ready';
  const preview = report?.observation;

  function submit(event) {
    event.preventDefault();
    void start();
  }

  return (
    <div className="page-stack">
      <div className="page-heading"><div><h1>Video Analysis</h1>
        <p>Analyse recorded traffic and review the annotated frame for this job.</p></div>
        {file && <button className="control secondary" type="button" onClick={reset}>Reset session</button>}
      </div>
      <div className="video-grid">
        <section className="surface panel">
          <h2 className="panel-title">Input video</h2>
          <form onSubmit={submit} className="form-stack">
            <input aria-label="Recorded traffic video" type="file" accept={accepted} ref={picker} className="sr-only"
              disabled={busy} onChange={(event) => { select(event.target.files[0]); event.target.value = ''; }} />
            <div className={`drop-zone${dragging ? ' dragging' : ''}`}
              onDragOver={(event) => { event.preventDefault(); if (!busy) setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => { event.preventDefault(); setDragging(false); if (!busy && event.dataTransfer.files[0]) select(event.dataTransfer.files[0]); }}>
              <span className="empty-icon" aria-hidden="true">↑</span>
              <strong>Drag and drop a video</strong>
              <span className="support-text">MP4, MOV, AVI, MKV or WebM · up to 100 MiB</span>
              <button type="button" className="control secondary" disabled={busy} onClick={() => picker.current?.click()}>Browse files</button>
            </div>
            {file && <div className="selected-file"><strong>{file.name}</strong>
              <span>{(file.size / (1024 * 1024)).toFixed(2)} MiB · {file.type || 'Video file'}</span></div>}
            {tracking && <fieldset className="line-fields" disabled={busy}>
              <legend>Counting line</legend>
              <label>Orientation<select value={orientation} onChange={(e) => setLine({ ...line, orientation: e.target.value })}>
                <option value="horizontal">Horizontal</option><option value="vertical">Vertical</option>
              </select></label>
              <label>Position (% from {orientation === 'horizontal' ? 'top' : 'left'})
                <input type="number" min="1" max="99" step="1" required value={position} onChange={(e) => setLine({ ...line, position: e.target.value })} />
              </label>
            </fieldset>}
            {ready && !tracking && <p className="support-text">Tracking unavailable. {ai.tracking?.error}</p>}
            {!ready && <p className="support-text">{ai?.error ?? 'Checking the local AI worker…'}</p>}
            <button className="control primary" type="submit" disabled={!canStart || busy}>
              {busy ? phaseLabels[phase] + '…' : ready && !tracking ? 'Run detection only' : 'Start analysis'}
            </button>
            {error && <p className="inline-error" role="alert">{error}</p>}
            {persistence?.status === 'failed' && <p className="inline-error" role="alert">{persistence.error}</p>}
            {persistence?.status === 'saved' && !busy && <p className="support-text">Job record saved to MongoDB.</p>}
          </form>
        </section>
        <section className="surface panel output-panel">
          <div className="panel-heading"><div><h2 className="panel-title">Annotated preview</h2>
            <p className="support-text">Peak frame and video artifacts from the current job</p></div>
            {phase !== 'idle' && <span className={`tag ${phase === 'failed' ? 'bad' : phase === 'completed' ? 'good' : 'working'}`} role="status">
              {phaseLabels[phase]}</span>}
          </div>
          {preview ? <>
            <figure className="video-preview">
              <img src={report.artifacts.preview} alt="Peak traffic frame with detected vehicles and annotations" />
              <figcaption>{report.source} · Frame {preview.frame_index + 1} at {preview.timestamp_sec.toFixed(2)} s · {report.framesProcessed} frames processed</figcaption>
            </figure>
            <ProcessingMetrics metrics={report.metrics} />
            <div className="artifact-links">
              <a className="control primary" href={report.artifacts.video}>Download annotated video</a>
              <a className="control secondary" href={report.artifacts.frames}>Frame counts CSV</a>
              <a className="control secondary" href={report.artifacts.detections}>Detections CSV</a>
              <button className="control secondary" type="button" onClick={onTracking}>View vehicle analytics</button>
            </div>
          </> : <div className="preview-placeholder"><div>
            <span className="empty-icon" aria-hidden="true">{busy ? '⌁' : '▷'}</span>
            <h3>{busy ? 'Analysis in progress' : 'No annotated frame yet'}</h3>
            <p>{busy ? 'The preview appears when this job completes.' : 'Choose a recorded video and start analysis.'}</p>
          </div></div>}
        </section>
      </div>
    </div>
  );
}
