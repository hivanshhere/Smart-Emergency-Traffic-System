# Smart Traffic Monitor project audit

Audit date 11 December 2026 IST. Branch `codex/daily-development`, starting commit `27e2013`. The worktree was clean at the start, including untracked files visible to Git. Local clips, model weights, existing run folders and review files were inventoried and retained. The audit used separate loopback HTTP ports and fresh run folders.

## System inspected

| Layer | Code and data inspected | Responsibility and verification |
| --- | --- | --- |
| React and Vite | Entry point, six views, service clients, session hook, chart, tracking, canvas, reports and styles | Video state is owned by the dashboard. Historical report fetch starts when Reports opens. The Simulation page polls snapshots while active, and the shell uses a status-only poll when the operator navigates away from an active run. |
| Express | Startup and bind configuration, routes, upload validation, artifact paths, job status, both child workers, watchdogs and shutdown | HTTP accepts one video job and one simulation at a time per service. The uploaded basename is metadata. The stream writes to a generated directory with a fixed input filename. Artifact names use an explicit list. Both workers use argument arrays. |
| Video and evaluation | CLI, YOLO adapter, OpenCV decode/encode, ByteTrack, counting, density and validation code, test fixtures and existing CSVs | YOLO predicts car, motorcycle, bus and truck. ByteTrack associates boxes into video-local IDs. LineCounter uses the box center, a deadband, gap checks and one event per ID/direction. Independent tracking templates remain empty. |
| SUMO and TraCI | Four approaches, versioned network, 12 movements, routes and demand, baseline runner, priority controller, experiments, live reporter and tests | The priority controller uses the predefined SUMO ambulance, a conflict-checked fixed-time plan, clearance and passage confirmation. Live snapshots and results flow through Python to Express and React. |
| Dependency and reports | README, manifests, examples, existing detection/tracking validation and simulation comparisons | Versions and evidence are recorded in the environment and integration reports. Recharts and the unused frontend latest-result wrapper were identified in source. Both were left in place during this audit. |

## Outcome

The local video pipeline, dashboard and both simulated control modes passed the functional checks listed in the integration report. The fixes keep counting-line settings across navigation and require complete exports before an AI job can publish results. Existing routes, YOLO26n weights, ByteTrack settings, SUMO control rules and historical reports were preserved.

One high-severity issue remains for operation on a shared network. The native SUMO TraCI listener bound to all IPv4 interfaces while Express and Vite bound to loopback. The Windows network configuration and native SUMO installation are outside the approved changes. Network reachability from another machine was outside the test scope.

The project is ready to start isolated custom ambulance detector development and evaluation. The current build is suitable for the verified local demo workflows. Connecting model output to an operational traffic controller requires independent emergency-event validation and resolution of the TraCI binding issue.

## Worktree changes

Before the audit, Git listed zero modified or untracked files. The audit changes the files below.

- `README.md` updates the button names and where the current exports appear.
- `backend/src/services/traffic.js` verifies that the required job exports exist and have content.
- `backend/test/api.test.js` reproduces and guards against published incomplete worker outputs.
- `frontend/src/services/useVideoAnalysis.js` owns the counting line with the analysis session.
- `frontend/src/pages/VideoAnalysis.jsx` uses those session settings and the unified reset action.
- Six reports under `docs/quality_assurance/` record the findings and checks.

[Bug registry](bug_registry.md) · [Integration results](integration_test_results.md) · [Regression results](regression_test_results.md) · [Environment](environment_audit.md) · [Known limitations](known_limitations.md)

## Acceptance evidence

| Checklist area | Result |
| --- | --- |
| AI readiness and inference, ByteTrack, directional unique-ID counting | Verified on the real highway and urban samples. Counting claims are at the track ID level. |
| Video upload and processing, annotated preview, MP4 and CSV | Verified in the dashboard and by decoding or reading returned HTTP artifacts. |
| Express, React navigation and isolated historical data | Verified by route tests, real requests and browser checks. |
| SUMO network, fixed-time, priority, yellow, all-red, priority green and recovery | Verified through the automated network tests, five matched fresh seed pairs and live browser observations. |
| Native SUMO-GUI, headless, dashboard live snapshots and stop | Verified with real workers. All three audited API runs released their owned SUMO child on stop. |
| Critical local regression | None observed within the listed coverage. High-severity native binding issue remains open. |

## Run the audited project

From the repository root, open two PowerShell terminals and start the two services.

```powershell
npm.cmd --prefix .\backend start
```

```powershell
npm.cmd --prefix .\frontend run dev
```

Open [Smart Traffic Monitor](http://127.0.0.1:5173/). Both video processing and the dashboard SUMO controls use this API. For a standalone paired SUMO check, use the existing project environment and scenario.

```powershell
.\.venv\Scripts\python.exe -B .\simulation\scripts\run_experiments.py --seeds 42
```
