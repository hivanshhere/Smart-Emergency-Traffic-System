# AI-Based Smart Emergency Traffic Control System for Smart Cities

A final-year B.Tech Computer Science and Engineering project that uses computer vision to monitor traffic and will evaluate emergency vehicle signal priority and coordinated green corridors in simulation.

**Prototype status.** The local CLI and Express API process recorded traffic video with YOLO26n. With ByteTrack available, the React dashboard also shows distinct track IDs and directional counting-line crossings alongside the peak-frame observations.

The standalone SUMO baseline runs a four-way junction with a fixed-time signal and one simulated ambulance. Headless and SUMO-GUI runs completed with all 232 vehicles arriving. [Simulation run commands](simulation/README.md) · [Baseline verification](docs/simulation/fixed_time_baseline.md)

## Problem statement

Congestion and traffic signal timing can delay emergency vehicles. Coordinating priority across intersections requires accounting for downstream queues, conflicting traffic movements, and simultaneous emergency requests. The project will use controlled simulation experiments to measure how the proposed policy affects emergency vehicle travel times and delays for other road users.

## Objectives

1. Detect and track vehicles in recorded traffic video.
2. Evaluate how reliably the system can identify ambulances, fire engines, and police vehicles.
3. Estimate vehicle counts, queue lengths, and density by lane or intersection approach.
4. Grant time-limited signal priority for confirmed emergency requests in simulation.
5. Coordinate green corridors across intersections using estimated arrival times.
6. Run reproducible experiments with SUMO and TraCI.
7. Display traffic observations, signal decisions, and experiment results in the dashboard.

## Current prototype

OpenCV reads local video sequentially. The COCO model uses class IDs 2 (car), 3 (motorcycle), 5 (bus), and 7 (truck). The CLI and dashboard use the same inference pipeline. Each successful run exports an annotated MP4, an annotated JPEG, and CSV reports. [Ultralytics COCO classes](https://docs.ultralytics.com/datasets/detect/coco/)

Standard COCO weights lack dedicated classes for ambulances, fire engines, and police vehicles. Emergency vehicle recognition will require a suitable labelled dataset and fine-tuning.

The evaluation plan distinguishes three modes. Recorded video measures detection quality, closed-loop SUMO simulation measures the effect of control policies, and video-event replay demonstrates integration.

## Technology stack

| Layer | Preferred technology | Intended role |
| --- | --- | --- |
| Frontend | React.js, Vite, JavaScript, Tailwind CSS | Local upload, job status, counts and annotated preview |
| Backend | Node.js, Express.js | Local REST API, upload validation and Python job lifecycle |
| Database | MongoDB Atlas or MongoDB Community, official Node.js driver | Persistent video jobs, vehicle tracks, crossing events and SUMO runs |
| AI | Python, Ultralytics YOLO26n, OpenCV, PyTorch | Offline video decoding, detection and frame metrics |
| Simulation | SUMO, TraCI | Road network, traffic movement, signal control and evaluation |
| Development | Git, GitHub, VS Code | Future version control, collaboration, editing |

Dependency manifests specify version ranges. The local CPU validation used Python 3.14.3, Ultralytics 8.4.220, OpenCV 4.14.0, and PyTorch 2.15.0+cpu.

## Project structure

```text
Traffic-Control- System/
|-- .gitignore
|-- README.md
|-- frontend/
|   |-- .env.example, index.html, package.json, vite.config.js
|   `-- src/                          # main.jsx, styles.css, components/, pages/, services/, assets/
|-- backend/
|   |-- .env.example, package.json
|   |-- src/                          # app.js, server.js, config/, controllers/, middleware/, models/, routes/, services/
|   `-- test/
|-- ai-engine/
|   |-- main.py, requirements.txt
|   |-- src/                          # detection/, tracking/, counting/, traffic_analysis/
|   `-- models/, datasets/, samples/, outputs/, tests/
|-- simulation/                       # networks/, routes/, config/, scripts/, tests/
`-- docs/
    |-- system_inspection.md
    |-- architecture/
    |   |-- module_design.md
    |   |-- system_architecture.md
    |   `-- system_architecture.mmd
    |-- decisions/
    |   `-- model_selection.md
    `-- research/
        |-- research_plan.md
        |-- research_matrix.md
        |-- research_gap.md
        `-- references.md
```

The original inspection report and research notes document the project's starting point.

## Local setup and run

Run the installation commands after setup is approved. The dashboard and API require Node.js 22.12 or later and npm. The workspace inspection found Node.js 24.14.0, npm 11.12.0, Python 3.14.3, and Git 2.53.0.windows.2. Start with CPU inference and verify that the AI dependencies install and import successfully in the Python environment. [PyTorch Windows setup](https://pytorch.org/get-started/locally/) · [Vite 7 guide](https://v7.vite.dev/guide/)

### AI video processing

From the project root, create and check the Python environment in PowerShell.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r .\ai-engine\requirements.txt
.\.venv\Scripts\python.exe -m pip check
```

Place an approved local traffic clip at `ai-engine/samples/traffic.mp4` and the trusted official `yolo26n.pt` file in `ai-engine/models/`, or pass your own paths using the CLI flags. The CLI checks that the weights file exists before loading the model. [Official YOLO26 weights release](https://github.com/ultralytics/assets/releases/tag/v8.4.0)

```powershell
.\.venv\Scripts\python.exe .\ai-engine\main.py --check
.\.venv\Scripts\python.exe .\ai-engine\main.py --input '.\ai-engine\samples\traffic.mp4' --weights '.\ai-engine\models\yolo26n.pt' --confidence 0.25 --imgsz 640 --output-dir '.\ai-engine\outputs' --frame-interval 1 --low-max 5 --medium-max 15
.\.venv\Scripts\python.exe .\ai-engine\main.py --input '.\ai-engine\samples\traffic.mp4' --track --line-orientation horizontal --line-position 0.5
```

Each run creates a new `run-*` directory with these outputs.

- `annotated.mp4` shows bounding boxes, class labels, confidence scores, the visible vehicle count, and the density label.
- `preview.jpg` shows the first processed frame with the highest visible count.
- `frames.csv` records total and per-class counts for every processed frame.
- `detections.csv` records each detection's class, confidence, and bounding box coordinates.
- `run.json` records the settings, frame counts and observation for the preview.

Set `--frame-interval N` to run inference on every Nth source frame, starting at frame index 0. The export contains those frames and uses the source FPS divided by N. The dashboard processes every frame with the default confidence, image size and density thresholds. The annotated MP4 uses OpenCV's `mp4v` codec without source audio. The dashboard displays the JPEG and offers the MP4 as a download.

ByteTrack links YOLO26n boxes across frames and gives each confirmed track a video-local ID. A tracking run adds IDs, movement direction when observed, and a counting line to the annotated outputs. It exports `tracks.csv`, `crossings.csv`, and a tracking summary in `run.json`. Tracking requires `lap >= 0.5.12`; `--check` reports detector and tracker readiness. Use `--check --track` to require both. Use interval 1 for best continuity.

- **Visible vehicles** are detector boxes in one frame. The density proxy uses this count and defaults to Low for 0–5, Medium for 6–15, and High for 16 or more.
- **Unique tracked vehicles** are distinct confirmed ByteTrack IDs across one video. Losing a track or switching IDs can affect the total.
- **Counting-line crossings** are confirmed moves between sides of the line. Each ID can count once in each direction. A horizontal line uses a fraction of frame height from the top, and a vertical line uses a fraction of width from the left.

### Backend and dashboard

Install the Node dependencies if they are missing and setup has been approved.

```powershell
npm.cmd --prefix .\backend ci
npm.cmd --prefix .\frontend ci
```

Open two PowerShell terminals at the project root. Start the backend in the first terminal.

```powershell
Set-Location .\backend
npm.cmd run dev
```

Start the frontend in the second terminal.

```powershell
Set-Location .\frontend
npm.cmd run dev
```

Once both servers are running, open the [dashboard](http://127.0.0.1:5173). The API listens on port `3001` by default. [Check API health](http://127.0.0.1:3001/api/health)

Open **Video Analysis**, choose a recorded video, configure the counting line, and select **Start analysis**. The API accepts MP4, MOV, AVI, MKV and WebM files up to 100 MiB, subject to the installed OpenCV decoder. **View vehicle analytics** opens IDs in the last processed frame, class-wise unique counts, recent crossings, and the tracking CSV downloads. The annotated video and detection CSVs are on Video Analysis. If ByteTrack is unavailable, the dashboard shows its status and offers detection-only processing.

The backend uses the root `.venv` when present. For a different Python executable, set `AI_PYTHON` in `backend/.env`. To change the API port, set `PORT` in the backend's `.env` and update `TRAFFIC_API_TARGET` in the frontend's `.env`. Both directories include an `.env.example`.

| Method and path | Purpose |
| --- | --- |
| `GET /api/health` | Express availability |
| `GET /api/traffic/ai/health` | YOLO26n readiness and upload size limit |
| `POST /api/traffic/jobs` | Start a job with raw video bytes. Send `Content-Length`, a matching video `Content-Type` or `application/octet-stream`, and the URL-encoded basename in `X-Video-Name`. For tracking, send `X-Counting-Line-Orientation` as `horizontal` or `vertical`, and optionally `X-Counting-Line-Position` (default `0.5`). |
| `GET /api/traffic/jobs/:id` | Processing, completed or failed |
| `GET /api/traffic/jobs/:id/results` | Preview-frame metrics, tracking summary when available, and output links |
| `GET /api/traffic/jobs/:id/artifacts/:name` | `preview`, `video`, `frames`, `detections`, plus `tracks` and `crossings` for tracking runs |
| `GET /api/traffic/latest` | Most recent successful result since the API started, or `awaiting_data` |
| `GET /api/traffic/validation` | Most recent local ground-truth comparison report, or `awaiting_data` |

The loopback API runs one video job at a time with a 30-minute worker timeout. It removes the temporary input when the job ends. Exports remain under `ai-engine/outputs/jobs/`. With MongoDB configured, saved video job URLs can be opened after a backend restart while their local files remain available.

### MongoDB storage and Run History

In Atlas, create or choose a database user with read/write access to `smart_traffic`. Add the backend machine's IP address to the Atlas access list. Use the Drivers connection string in the local, Git-ignored `backend/.env`. Keep the password in that file and URL-encode reserved characters in the username or password when needed.

```dotenv
MONGODB_URI="mongodb+srv://<database-user>:<password>@<cluster-host>/?retryWrites=true&w=majority"
MONGODB_DB=smart_traffic
```

Restart the backend and open **Run History**. The page checks MongoDB, then loads up to 50 recent video jobs and SUMO runs, including failed jobs and their recorded errors. Starting a new run requires MongoDB to acknowledge its initial record. If the final write fails, the current session reports the save failure. Video and CSV artifacts remain on disk. Earlier project reports are available under **Model Evaluation & Reports**.

See the [MongoDB persistence audit](docs/architecture/mongodb_persistence.md) for the collections, actual records and the Compass walkthrough.

The local APIs are `GET /api/history/health`, `GET /api/history/runs`, and `GET /api/history/runs/:id`. The live Video Analysis and SUMO pages continue to work when history is unavailable. [Atlas connection setup](https://www.mongodb.com/docs/atlas/driver-connection/)

### SUMO Simulation dashboard

Start the same backend and frontend and open **SUMO Simulation** in Smart Traffic Monitor. Choose fixed-time or emergency-priority mode, seed and Headless or SUMO-GUI, then select **Start Simulation**. The dashboard polls actual TraCI snapshots for ambulance position, per-approach signals and the timestamped priority timeline. **Stop Simulation** closes the owned SUMO session and saves a partial report. The backend uses the existing project Python environment by default, with `SIMULATION_PYTHON` available as a server-side override.

The simulation endpoints are `GET /api/simulation/health`, `POST /api/simulation/start`, `GET /api/simulation/status`, `GET /api/simulation/state`, `POST /api/simulation/stop` and `GET /api/simulation/results`. [REST inputs and statuses](docs/simulation/live_state_api.md) · [Mentor demo steps](docs/simulation/dashboard_demo_guide.md)

### SUMO Simulation dashboard

Start the same backend and frontend and open **SUMO Simulation** in Smart Traffic Monitor. Choose fixed-time or emergency-priority mode, seed and Headless or SUMO-GUI, then select **Start Simulation**. The dashboard polls actual TraCI snapshots for ambulance position, per-approach signals and the timestamped priority timeline. **Stop Simulation** closes the owned SUMO session and saves a partial report. The backend uses the existing project Python environment by default, with `SIMULATION_PYTHON` available as a server-side override.

The simulation endpoints are `GET /api/simulation/health`, `POST /api/simulation/start`, `GET /api/simulation/status`, `GET /api/simulation/state`, `POST /api/simulation/stop` and `GET /api/simulation/results`. [REST inputs and statuses](docs/simulation/live_state_api.md) · [Mentor demo steps](docs/simulation/dashboard_demo_guide.md)

### Tests

Run these commands from the project root. The Python tests cover validation, counting, density, frame sampling and output generation with mocked adapters. The Express tests cover uploads, job status, results, and artifact routing with a test worker.

```powershell
Push-Location .\ai-engine
python -B -m unittest discover -s tests -v
Pop-Location
npm.cmd --prefix .\backend test
npm.cmd --prefix .\frontend run build
```

For a real-data check, the first three seconds of Roboflow Supervision's `vehicles.mp4` sample were saved locally as `ai-engine/samples/traffic-test-3s.mp4`. The CPU run processed all 75 frames and exported the annotated video at the source's 25 FPS. The peak preview showed 6 visible detections (5 cars and 1 truck), which maps to Medium at the default thresholds. [Roboflow sample source](https://supervision.roboflow.com/latest/assets/)

## Documentation

- [Standalone SUMO simulation](simulation/README.md) · [Junction and signal design](docs/simulation/single_junction_design.md) · [Fixed-time baseline](docs/simulation/fixed_time_baseline.md)
- [Vehicle tracking architecture](docs/architecture/vehicle_tracking.md)
- [Tracking validation and performance](docs/testing/tracking_validation.md)
- [Unique vehicle and crossing counts](docs/testing/unique_vehicle_counting.md)
- Local review workflow, pilot results and annotation format. [Vehicle detection validation](docs/testing/vehicle_detection_validation.md) · [Ground-truth CSV template](docs/testing/ground_truth_template.csv)
- CPU benchmark and camera-specific density analysis. [Performance results](docs/testing/performance_results.md) · [Density calibration](docs/testing/density_calibration.md)
- Installed tools, missing packages, and inspection limitations. [System inspection](docs/system_inspection.md)
- Current prototype and proposed system design. [System architecture](docs/architecture/system_architecture.md)
- Standalone Mermaid source for the proposed architecture. [Architecture diagram](docs/architecture/system_architecture.mmd)
- File responsibilities, CSV formats, and API responses. [Module design](docs/architecture/module_design.md)
- YOLO26n selection and planned model comparison. [Model selection](docs/decisions/model_selection.md)
- Research themes, search queries, and evaluation methods. [Research plan](docs/research/research_plan.md)
- Source screening and evidence collection. [Research matrix](docs/research/research_matrix.md)
- Hypotheses to verify against the literature. [Candidate research gaps](docs/research/research_gap.md)
- Source links and reading status. [References](docs/research/references.md)

## Future development roadmap

Each stage advances after its results have been reviewed.

| Stage | Work | Completion criteria |
| --- | --- | --- |
| 0: Foundation | Inspection, architecture, research framework | Initial documents in place |
| 1: Local monitoring prototype | YOLO26n CLI, frame counts, density proxy, API and dashboard foundation | Basic tests and an approved local video run |
| 2: General vehicle baseline | Manual frame validation, then tracking and line crossings | Manual-label comparison, latency and failure notes |
| 3: Emergency recognition | Dataset audit, custom classes, temporal confirmation | Held-out precision/recall, false alerts and missed events |
| 4: Single intersection | SUMO fixed-time baseline, then priority state machine | Repeatable runs, clearance and timeout checks |
| 5: Coordination | Small corridor, conflicting requests, downstream queues | Paired comparisons and normal-traffic delay analysis |
| 6: Dashboard and persistence | React/Express/Mongoose integration | Event validation, reconnect and failure tests |
| 7: Evaluation and report | Ablations, repeated seeds, limitations, demonstration | Reproducible results and evidence-backed conclusions |

## Current boundaries

The current implementation covers offline video processing and a loopback dashboard with fixed-time and emergency-priority SUMO runs. Atlas connectivity, multi-junction scenarios and custom emergency vehicle detection are planned milestones.
