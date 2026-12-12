import { lazy, Suspense, useEffect, useState } from 'react';
import { ClassChart, TrafficMetrics, VehicleAnalytics, phaseLabels } from '../components/TrafficAnalytics.jsx';
import SimulationDashboard from './SimulationDashboard.jsx';
import VideoAnalysis from './VideoAnalysis.jsx';
import { simulationStatus } from '../services/simulationApi.js';
import { getAiHealth, getHealth, getHistoryHealth } from '../services/trafficApi.js';
import { useVideoAnalysis } from '../services/useVideoAnalysis.js';

const Reports = lazy(() => import('./Reports.jsx'));
const RunHistory = lazy(() => import('./RunHistory.jsx'));

const navigation = [
  ['overview', 'Overview', '▦'], ['video', 'Video Analysis', '▷'],
  ['tracking', 'Vehicle Tracking', '⌖'], ['sumo', 'SUMO Simulation', '✛'],
  ['reports', 'Model Evaluation & Reports', '▤'], ['history', 'Run History', '≡'], ['project', 'Project Information', 'ⓘ'],
];
const activeSimulation = new Set(['starting', 'running', 'stopping']);

function Sidebar({ page, navigate, collapsed, toggle, mobileOpen }) {
  return (
    <aside className={`sidebar${mobileOpen ? ' sidebar-open' : ''}`} aria-label="Application sidebar">
      <button type="button" className="brand" onClick={() => navigate('overview')} aria-label="Smart Traffic Monitor overview">
        <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
        <span className="nav-label"><strong>Smart Traffic Monitor</strong><small>Traffic operations</small></span>
      </button>
      <nav className="sidebar-nav" aria-label="Main navigation">
        {navigation.map(([id, label, glyph]) => <button key={id} type="button" onClick={() => navigate(id)}
          aria-current={page === id ? 'page' : undefined} aria-label={label} title={collapsed ? label : undefined}
          className={`nav-item${page === id ? ' selected' : ''}`}>
          <span className="nav-glyph" aria-hidden="true">{glyph}</span><span className="nav-label">{label}</span>
        </button>)}
      </nav>
      <button type="button" className="collapse-button" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={toggle}>
        <span aria-hidden="true">{collapsed ? '»' : '«'}</span><span className="nav-label">Collapse sidebar</span>
      </button>
    </aside>
  );
}

function Overview({ session, ai, navigate }) {
  const { report, file, phase } = session;
  return (
    <div className="page-stack">
      <section className="operations-hero">
        <div className="hero-content">
          <span className="hero-label"><span /> Traffic operations</span>
          <h1>Traffic overview</h1>
          <p>Review vehicle activity from recorded footage or observe a simulated junction in real time.</p>
          <div className="hero-actions">
            <button className="control hero-action" type="button" onClick={() => navigate('video')}>Analyse a video <span aria-hidden="true">↗</span></button>
            <button className="control hero-secondary" type="button" onClick={() => navigate('sumo')}>Open SUMO Simulation</button>
          </div>
        </div>
        <div className="hero-schematic" aria-hidden="true">
          <i className="schematic-ring one" /><i className="schematic-ring two" />
          <i className="schematic-line vertical" /><i className="schematic-line horizontal" />
          <i className="schematic-node" /><i className="schematic-dot north" /><i className="schematic-dot east" /><i className="schematic-dot west" />
        </div>
      </section>
      <div className="section-line"><h2>Current video session</h2><span>{file ? file.name : 'No video selected'}</span></div>
      <TrafficMetrics session={session} ai={ai} />
      <div className="overview-grid">
        <ClassChart values={report?.observation?.counts} title="Vehicle class breakdown" description="Visible detections in the peak frame" />
        <section className="surface panel">
          <h2 className="panel-title">Session activity</h2>
          <p className="support-text">Video analysis workflow</p>
          <ol className="session-steps">
            <li><span className={file ? 'step done' : 'step'}>1</span><div><strong>Select footage</strong><small>{file?.name ?? 'Choose a local traffic clip'}</small></div></li>
            <li><span className={phase !== 'idle' ? 'step done' : 'step'}>2</span><div><strong>Process video</strong><small>{phase !== 'idle' ? phaseLabels[phase] : 'Run YOLO26n and tracking if available'}</small></div></li>
            <li><span className={report ? 'step done' : 'step'}>3</span><div><strong>Review results</strong><small>{report ? 'Preview and CSV artifacts are ready' : 'Annotated frame and exports appear when ready'}</small></div></li>
          </ol>
        </section>
      </div>
    </div>
  );
}

function ProjectInformation() {
  return <div className="page-stack">
    <div className="page-heading"><div><h1>Project Information</h1><p>AI-Based Smart Emergency Traffic Control System for Smart Cities</p></div></div>
    <section className="surface panel">
      <h2 className="panel-title">Problem and objectives</h2>
      <p className="support-text">Traffic congestion and signal timing can delay emergency vehicles. This final-year project measures vehicle activity from recorded footage and evaluates emergency signal priority in a controlled single-junction simulation.</p>
    </section>
    <div className="analytics-grid">
      <section className="surface panel"><h2 className="panel-title">Implemented modules</h2><ul className="project-list">
        <li>Recorded-video detection, annotation and exports</li><li>ByteTrack IDs and directional line crossings</li>
        <li>Fixed-time and emergency-priority SUMO runs with live dashboard controls</li><li>Historical validation and paired simulation reports</li>
      </ul></section>
      <section className="surface panel"><h2 className="panel-title">Technology stack</h2><ul className="project-list">
        <li>React, Vite and Tailwind CSS</li><li>Node.js and Express REST APIs</li><li>Python, OpenCV, YOLO26n and ByteTrack</li>
        <li>SUMO and TraCI</li>
      </ul></section>
    </div>
    <section className="surface panel"><h2 className="panel-title">Planned work</h2><p className="support-text">Custom emergency vehicle recognition and multi-junction green corridors.</p></section>
  </div>;
}

export default function Dashboard() {
  const [page, setPage] = useState('overview');
  const [sidebar, setSidebar] = useState({ collapsed: false, mobileOpen: false });
  const [refresh, setRefresh] = useState(0);
  const [api, setApi] = useState(null);
  const [ai, setAi] = useState(null);
  const [database, setDatabase] = useState(null);
  const [sim, setSim] = useState(null);
  const [openedReports, setOpenedReports] = useState(false);
  const analysis = useVideoAnalysis(ai);
  const simActive = activeSimulation.has(sim?.status);

  function navigate(next) {
    if (next === 'reports') setOpenedReports(true);
    setPage(next);
    setSidebar((value) => ({ ...value, mobileOpen: false }));
    window.scrollTo(0, 0);
  }

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    getHealth(signal).then((result) => { if (!signal.aborted) setApi(result.status === 'ok'); })
      .catch(() => { if (!signal.aborted) setApi(false); });
    getHistoryHealth(signal).then(({ status }) => { if (!signal.aborted) setDatabase(status); })
      .catch(() => { if (!signal.aborted) setDatabase('unavailable'); });
    getAiHealth(signal).then((result) => { if (!signal.aborted) setAi(result); })
      .catch((failure) => { if (!signal.aborted) setAi({ status: 'unavailable', error: failure.message }); });
    simulationStatus(signal).then((result) => { if (!signal.aborted) setSim(result); })
      .catch(() => { if (!signal.aborted) setSim(null); });
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    if (!simActive || page === 'sumo') return;
    const controller = new AbortController();
    const { signal } = controller;
    let timer;
    async function poll() {
      try {
        const result = await simulationStatus(signal);
        if (!signal.aborted) setSim(result);
        if (!activeSimulation.has(result.status)) return;
      } catch { /* Retry while the simulation is active. */ }
      if (!signal.aborted) timer = window.setTimeout(poll, 2000);
    }
    timer = window.setTimeout(poll, 2000);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [simActive, page]);

  return (
    <div className={`app-shell${sidebar.collapsed ? ' collapsed' : ''}`}>
      <Sidebar page={page} navigate={navigate} collapsed={sidebar.collapsed} mobileOpen={sidebar.mobileOpen}
        toggle={() => setSidebar((value) => ({ ...value, collapsed: !value.collapsed }))} />
      {sidebar.mobileOpen && <button type="button" className="sidebar-backdrop" aria-label="Close navigation"
        onClick={() => setSidebar((value) => ({ ...value, mobileOpen: false }))} />}
      <div className="workspace">
        <header className="workspace-header">
          <div className="header-page">
            <button className="control secondary mobile-menu" type="button" aria-label="Toggle navigation" aria-expanded={sidebar.mobileOpen}
              onClick={() => setSidebar((value) => ({ ...value, mobileOpen: !value.mobileOpen }))}>☰</button>
            <strong>{navigation.find(([id]) => id === page)[1]}</strong>
          </div>
          <div className="header-status">
            <span className={`tag ${api === true ? 'good' : api === false ? 'bad' : 'neutral'}`} role="status">
              <i />{api === null ? 'Checking API' : api ? 'API online' : 'API offline'}
            </span>
            <button type="button" className={`tag ${database === 'ready' ? 'good' : database ? 'bad' : 'neutral'}`}
              onClick={() => navigate('history')}>
              MongoDB · {database === null ? 'checking' : database === 'ready' ? 'ready' : database === 'disabled' ? 'not configured' : 'unavailable'}
            </button>
            {sim && <button className={`tag sim-tag ${simActive ? 'good' : 'neutral'}`} onClick={() => navigate('sumo')} type="button">SUMO · {sim.status}</button>}
            <button type="button" className="control secondary header-refresh" aria-label="Refresh service status" onClick={() => { setApi(null); setDatabase(null); setRefresh((v) => v + 1); }}>↻ <span>Refresh</span></button>
          </div>
        </header>
        <main className="workspace-content">
          {page === 'overview' && <Overview session={analysis.session} ai={ai} navigate={navigate} />}
          {page === 'video' && <VideoAnalysis analysis={analysis} ai={ai} onTracking={() => navigate('tracking')} />}
          {page === 'tracking' && <VehicleAnalytics session={analysis.session} onAnalyse={() => navigate('video')} />}
          {page === 'sumo' && <SimulationDashboard onStatus={setSim} />}
          {openedReports && <div hidden={page !== 'reports'}><Suspense fallback={<p role="status">Loading reports…</p>}><Reports /></Suspense></div>}
          {page === 'history' && <Suspense fallback={<p role="status">Loading run history…</p>}><RunHistory /></Suspense>}
          {page === 'project' && <ProjectInformation />}
        </main>
      </div>
    </div>
  );
}
