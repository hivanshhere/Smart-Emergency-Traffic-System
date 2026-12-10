import { useEffect, useRef } from 'react';

const sides = { N: 'North', S: 'South', E: 'East', W: 'West' };
const colors = { Green: '#15803d', Yellow: '#a16207', Red: '#b91c1c', Unavailable: '#64748b' };
const eventNames = {
  simulation_started: 'Simulation started',
  ambulance_observed: 'Simulated ambulance observed',
  ambulance_arrived: 'Ambulance arrived at its destination',
  request_received: 'Emergency priority requested',
  priority_green_activated: 'Priority green applied',
  junction_entry: 'Ambulance entered the junction',
  junction_exit: 'Ambulance cleared the junction',
  passage_confirmed: 'Ambulance passage confirmed',
  fixed_cycle_resumed: 'Normal traffic cycle resumed',
  priority_timeout: 'Priority timed out',
  request_rejected: 'Priority request rejected',
  priority_cancelled: 'Priority cancelled',
  clearance_extended: 'All-red clearance extended',
  ambulance_lost: 'Ambulance observation lost',
  safety_abort: 'Simulation stopped by the controller',
};

function lightState(movements = []) {
  if (movements.includes('G') || movements.includes('g')) return 'Green';
  if (movements.includes('y')) return 'Yellow';
  return movements.length ? 'Red' : 'Unavailable';
}

function JunctionCanvas({ geometry, ambulance, approaches }) {
  const canvas = useRef(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const [left, bottom, right, top] = geometry.bounds;
    const size = 480, pad = 48;
    const scale = (size - 2 * pad) / Math.max(right - left, top - bottom);
    const point = ([x, y]) => [(size + (2 * x - left - right) * scale) / 2, (size + (top + bottom - 2 * y) * scale) / 2];
    const path = (points) => {
      ctx.beginPath();
      points.forEach((position, index) => {
        const [x, y] = point(position);
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
    };
    ctx.fillStyle = '#eaf2fa';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#d6e4f1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let offset = 24; offset < size; offset += 24) {
      ctx.moveTo(offset, 0); ctx.lineTo(offset, size);
      ctx.moveTo(0, offset); ctx.lineTo(size, offset);
    }
    ctx.stroke();
    ctx.strokeStyle = '#243c57';
    ctx.lineWidth = Math.max(3, 3.2 * scale);
    for (const lane of geometry.lanes) {
      path(lane);
      ctx.stroke();
    }
    path(geometry.junction);
    ctx.closePath();
    ctx.fillStyle = '#243c57';
    ctx.fill();
    ctx.strokeStyle = '#6b8299';
    ctx.lineWidth = .8;
    ctx.setLineDash([4, 5]);
    for (const lane of geometry.lanes) {
      path(lane);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.textAlign = 'center';
    ctx.font = '600 16px system-ui';
    for (const [side, x, y] of [['N', 240, 30], ['S', 240, 460], ['W', 31, 225], ['E', 449, 225]]) {
      ctx.fillStyle = colors[lightState(approaches[side])];
      ctx.fillText(sides[side], x, y);
    }
    if (ambulance.active && ambulance.position) {
      const [x, y] = point(ambulance.position);
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, Math.PI * 2);
      ctx.fillStyle = '#e11d4855';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#e11d48';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
    }
  }, [geometry, ambulance, approaches]);

  return <canvas ref={canvas} width="480" height="480" role="img"
    aria-label={`SUMO four-way intersection${ambulance.active ? `, ambulance on ${ambulance.lane}` : ''}`}
    className="sim-map" />;
}

function Detail({ label, children }) {
  return <div><dt className="text-slate-500">{label}</dt><dd className="mt-0.5 break-words font-medium text-slate-900">{children ?? '—'}</dd></div>;
}

function EventTimeline({ events }) {
  const items = events.flatMap((entry) => {
    const title = entry.event === 'phase_applied'
      ? (entry.signal_state?.includes('y') ? 'Yellow clearance started'
        : /^r+$/.test(entry.signal_state) ? 'All-red clearance started' : null)
      : eventNames[entry.event];
    return title ? [{ title, time: entry.time_s }] : [];
  });
  return (
    <section className="surface panel" aria-labelledby="simulation-events">
      <h2 id="simulation-events" className="panel-title">Emergency event timeline</h2>
      {items.length === 0 ? <p className="mt-2 text-sm text-slate-600">Waiting for simulation events.</p> :
        <ol className="mt-3 divide-y divide-slate-100 text-sm text-slate-700">
          {items.map(({ title, time }, index) => <li key={index} className="flex gap-4 py-2">
            <span className="tag neutral w-16 shrink-0 tabular-nums">{time} s</span><span>{title}</span>
          </li>)}
        </ol>}
    </section>
  );
}

export function SimulationState({ snapshot }) {
  const { ambulance, signal, priority, geometry } = snapshot;
  return (
    <>
      <div className="simulation-grid">
        <section className="surface panel" aria-labelledby="junction-map">
          <div className="panel-heading"><h2 id="junction-map" className="panel-title">Junction {signal.signal_id}</h2><span className="tag neutral">SUMO geometry</span></div>
          <JunctionCanvas geometry={geometry} ambulance={ambulance} approaches={signal.approaches} />
          <p className="mt-2 text-sm text-slate-600"><span className="text-rose-700" aria-hidden="true">●</span> Simulated ambulance · SUMO coordinates</p>
        </section>
        <div className="grid content-start gap-4">
          <section className="surface panel" aria-labelledby="signal-state">
            <h2 id="signal-state" className="panel-title">Traffic signal</h2>
            <p className="mt-2 text-sm text-slate-700">
              Phase {signal.phase_index} · {signal.phase_name.replaceAll('_', ' ')} · {signal.remaining_s} s until scheduled change
            </p>
            <p className="mt-1 text-sm text-slate-700">
              {signal.all_red ? 'All-red clearance' : signal.yellow ? 'Yellow clearance'
                : `Green approach: ${Object.keys(sides).filter((side) => lightState(signal.approaches[side]) === 'Green').map((side) => sides[side]).join(', ') || 'Unavailable'}`}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {Object.entries(sides).map(([side, label]) => {
                const state = lightState(signal.approaches[side]);
                return <span key={side} className={`tag ${{ Green: 'good', Yellow: 'working', Red: 'bad' }[state] ?? 'neutral'}`}
                  ><i />{label} {state}</span>;
              })}
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <Detail label="Priority requested">{priority.requested ? `At ${priority.request_time_s} s` : 'No'}</Detail>
              <Detail label="Priority green applied">{priority.green_applied ? `At ${priority.green_time_s} s` : 'No'}</Detail>
              <Detail label="Priority green now">{priority.green_active ? 'Active' : 'Inactive'}</Detail>
              <Detail label="Recovery">{priority.recovered ? 'Fixed cycle resumed' : priority.recovering ? 'In progress' : '—'}</Detail>
            </dl>
          </section>
          <section className="surface panel" aria-labelledby="sim-ambulance">
            <h2 id="sim-ambulance" className="panel-title">Simulated ambulance</h2>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <Detail label="SUMO ID">{ambulance.vehicle_id}</Detail>
              <Detail label="Junction status">{ambulance.junction_status.replaceAll('_', ' ')}</Detail>
              <Detail label="Road">{ambulance.road}</Detail>
              <Detail label="Lane">{ambulance.lane}</Detail>
              <Detail label="Lane position">{ambulance.lane_position_m == null ? null : `${ambulance.lane_position_m.toFixed(1)} m`}</Detail>
              <Detail label="Coordinates">{ambulance.position?.map((n) => n.toFixed(1)).join(', ')}</Detail>
              <Detail label="Speed">{ambulance.speed_m_s == null ? null : `${ambulance.speed_m_s.toFixed(1)} m/s`}</Detail>
              <Detail label="Route">{ambulance.route?.join(' → ')}</Detail>
            </dl>
          </section>
        </div>
      </div>
      <EventTimeline events={snapshot.events} />
    </>
  );
}
