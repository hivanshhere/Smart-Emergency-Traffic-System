import { useEffect, useState } from 'react';
import MetricCard from '../components/MetricCard.jsx';
import { getHealth, getLatestTraffic } from '../services/trafficApi.js';

const vehicleClasses = ['Car', 'Motorcycle', 'Bus', 'Truck'];

export default function Dashboard() {
  const [check, setCheck] = useState(0);
  const [result, setResult] = useState(null);
  const loading = result?.check !== check;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.allSettled([getHealth(signal), getLatestTraffic(signal)]).then(([health, traffic]) => {
      if (signal.aborted) return;
      setResult({
        check,
        apiOnline: health.status === 'fulfilled' && health.value?.status === 'ok',
        trafficAvailable: traffic.status === 'fulfilled' && traffic.value?.status === 'awaiting_data',
      });
    });
    return () => controller.abort();
  }, [check]);

  let apiStatus = 'Checking API';
  let observationStatus = 'Checking for observations';
  if (!loading) {
    apiStatus = result.apiOnline ? 'API online' : 'API unavailable';
    observationStatus = result.trafficAvailable ? 'No observations yet' : 'Traffic endpoint unavailable';
  }

  return (
    <>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
          <a className="font-semibold tracking-tight text-slate-950" href="/">Smart Traffic Monitor</a>
          <span className="flex items-center gap-2 text-sm font-medium text-slate-700" role="status">
            <span aria-hidden="true" className={`size-2 rounded-full ${
              loading ? 'bg-slate-400' : result.apiOnline ? 'bg-emerald-600' : 'bg-amber-600'
            }`} />
            {apiStatus}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Traffic overview</h1>
            <p className="mt-2 text-slate-600">Local recorded-video prototype</p>
          </div>
          <button
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-60"
            type="button"
            disabled={loading}
            onClick={() => setCheck(check + 1)}
          >
            {loading ? 'Checking…' : 'Refresh status'}
          </button>
        </div>

        <div className="mt-7 grid gap-4 sm:grid-cols-3">
          <MetricCard label="Visible vehicles" value="Unavailable" description="Detections in a single frame" />
          <MetricCard label="Density proxy" value="Unavailable" description="Based on visible vehicle count" />
          <MetricCard label="Source video" value="None" description="Video runs currently export local files" />
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[2fr_1fr]">
          <section className="surface p-5 sm:p-6" aria-labelledby="observations">
            <h2 id="observations" className="text-lg font-semibold tracking-tight text-slate-950">Frame observations</h2>
            <div className="mt-5 grid min-h-48 place-items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-8 text-center" aria-live="polite">
              <div>
                <p className="font-semibold text-slate-800">{observationStatus}</p>
                {!loading && (
                  <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-600">
                    {result.trafficAvailable
                      ? 'AI runs save CSV files locally. Dashboard import is pending.'
                      : 'Check that the local backend is running, then refresh status.'}
                  </p>
                )}
              </div>
            </div>
          </section>

          <section className="surface p-5 sm:p-6" aria-labelledby="vehicle-classes">
            <h2 id="vehicle-classes" className="text-lg font-semibold tracking-tight text-slate-950">Vehicle classes</h2>
            <ul className="mt-4 divide-y divide-slate-200 text-sm text-slate-700">
              {vehicleClasses.map((label) => <li className="py-3" key={label}>{label}</li>)}
            </ul>
          </section>
        </div>
      </main>
    </>
  );
}
