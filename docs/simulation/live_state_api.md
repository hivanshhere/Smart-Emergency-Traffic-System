# Simulation live-state API

Use the existing local Express API at `http://127.0.0.1:3001` or the dashboard's Vite proxy. Responses are uncached.

| Method and path | Behaviour |
| --- | --- |
| `GET /api/simulation/health` | Returns standalone SUMO, SUMO-GUI and controller availability, overall readiness and current session metadata. |
| `POST /api/simulation/start` | Accepts JSON containing `mode`, `seed` and `gui`. Returns 202 with a job ID and starting status. |
| `GET /api/simulation/status` | Current job ID, mode, seed, GUI setting, status, start time, last update and simulation time. |
| `GET /api/simulation/state` | Current status and latest actual worker snapshot. The snapshot is null before the first valid update. |
| `POST /api/simulation/stop` | Accepts the current job ID and requests a cooperative stop. Returns the terminal status after the worker closes. |
| `GET /api/simulation/results` | Current status and available terminal run summary. The result is null while active or when no summary is available. |

Start and stop require `Content-Type: application/json`. Start accepts exactly the three fields below. The seed is an integer from 0 to 2147483647.

```json
{"mode":"emergency_priority","seed":42,"gui":false}
```

Stop accepts only `{"jobId":"<current job ID>"}`. Invalid bodies return 400, duplicate starts or an obsolete stop ID return 409, unavailable runtime returns 503, and a pending stop can return 504 while the backend still owns the active worker. Retrying stop for the same finished job returns its existing terminal status.

Lifecycle values are `idle`, `starting`, `running`, `stopping`, `completed`, `stopped` and `failed`. `startedAt` is an ISO wall-clock timestamp and `updatedAt` is wall-clock milliseconds. `time_s` and event times use SUMO simulation seconds.

A snapshot includes actual geometry and bounds, the simulated ambulance's active status and current TraCI position, lanes and route, signal ID and state string, program phase name/index and reported time until the scheduled switch, and the per-approach link states. The `priority` object separates `requested`, `green_applied` and `green_active`. Entry, exit, recovery and simulation events carry timestamps when observed. The current-phase countdown is SUMO's scheduled switch time and may change as the controller holds or releases a phase. A fixed-time session keeps priority inactive.
