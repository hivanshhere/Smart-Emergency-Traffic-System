import MetricCard from './MetricCard.jsx';

export default function TrackingResults({ tracking, artifacts, busy, vehicleClasses }) {
  return (
    <section className="surface mt-4 p-5 sm:p-6" aria-labelledby="vehicle-tracking">
      <h2 id="vehicle-tracking" className="text-lg font-semibold text-slate-950">Vehicle tracking</h2>
      {tracking
        ? <TrackingDetails tracking={tracking} artifacts={artifacts} vehicleClasses={vehicleClasses} />
        : <p className="mt-2 text-sm text-slate-600">
          {busy ? 'Tracking results will appear when available.' : 'Tracking results are unavailable for this run.'}
        </p>}
    </section>
  );
}

function TrackingDetails({ tracking, artifacts, vehicleClasses }) {
  const { last_frame: lastFrame, line, recent_crossings: crossings } = tracking;
  const directions = Object.entries(tracking.crossing_direction_counts)
    .map(([direction, count]) => `${count} ${direction}`).join(' · ');
  return (
    <>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <MetricCard label="Tracked in last frame" value={lastFrame.tracked_count}
          description={`Frame ${lastFrame.frame_index + 1} · ${lastFrame.timestamp_sec.toFixed(2)} s`} />
        <MetricCard label="Unique ByteTrack IDs" value={tracking.unique_count}
          description="Tracker identifiers across the clip. Physical vehicle count is unverified." />
        <MetricCard label="Counting-line crossings" value={tracking.crossing_count}
          description={`${tracking.unique_crossing_count} distinct IDs · ${directions}`} />
      </div>
      <p className="mt-3 text-sm text-slate-600">
        {line.orientation === 'horizontal' ? 'Horizontal' : 'Vertical'} line · {Number((line.position * 100).toFixed(2))}%
        from the {line.orientation === 'horizontal' ? 'top' : 'left'} · Tracking accuracy unverified
      </p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-950">Unique IDs by class</h3>
          <dl className="mt-1 divide-y divide-slate-200 text-sm text-slate-700">
            {Object.entries(vehicleClasses).map(([id, label]) => (
              <div className="flex justify-between py-2" key={id}>
                <dt>{label}</dt><dd>{tracking.unique_class_counts[id]}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-slate-950">Tracks in the last frame</h3>
          {lastFrame.vehicles.length ? (
            <ul className="mt-1 max-h-48 divide-y divide-slate-200 overflow-y-auto text-sm text-slate-700">
              {lastFrame.vehicles.map((vehicle) => (
                <li className="py-2" key={vehicle.track_id}>
                  #{vehicle.track_id} · {vehicleClasses[vehicle.vehicle_class]} · {(100 * vehicle.confidence).toFixed(0)}%
                  {' · '}{vehicle.direction ?? 'Direction unavailable'}
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-slate-600">No confirmed tracks in the last frame.</p>}
        </div>
      </div>
      <h3 className="mt-4 text-sm font-semibold text-slate-950">Recent counting-line crossings</h3>
      {crossings.length ? (
        <div className="mt-1 overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-700">
            <thead className="border-b border-slate-200">
              <tr>{['Time', 'Track ID', 'Class', 'Direction'].map((label) => (
                <th scope="col" className="py-2 pr-3" key={label}>{label}</th>
              ))}</tr>
            </thead>
            <tbody>{[...crossings].reverse().map((event) => (
              <tr className="border-b border-slate-100" key={`${event.track_id}-${event.direction}`}>
                <td className="py-2 pr-3">{event.timestamp_sec.toFixed(2)} s</td>
                <td className="py-2 pr-3">#{event.track_id}</td>
                <td className="py-2 pr-3">{vehicleClasses[event.vehicle_class]}</td>
                <td className="py-2">{event.direction}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : <p className="mt-2 text-sm text-slate-600">No crossings recorded for this line.</p>}
      <div className="mt-4 flex flex-wrap gap-4 text-sm font-semibold text-emerald-800">
        {artifacts.tracks && <a className="underline" href={artifacts.tracks}>Tracks CSV</a>}
        {artifacts.crossings && <a className="underline" href={artifacts.crossings}>All crossings CSV</a>}
      </div>
    </>
  );
}
