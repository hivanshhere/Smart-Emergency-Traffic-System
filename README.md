# AI-Based Smart Emergency Traffic Control System for Smart Cities

A final-year B.Tech Computer Science and Engineering project that uses computer vision to monitor traffic and will evaluate emergency vehicle signal priority and coordinated green corridors in simulation.

**Prototype status.** The local video-processing CLI, Express API, and React dashboard are implemented. Real-video inference and application runtime checks are pending dependency setup.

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

OpenCV reads local video, and YOLO26n detects cars, motorcycles, buses, and trucks. The Python CLI saves an annotated video and CSV reports for each run. The React dashboard displays the Express API status and an empty traffic state while import of local AI exports is pending. Future milestones include tracking, worker communication, MongoDB Atlas persistence, and SUMO/TraCI evaluation.

Standard COCO weights lack dedicated classes for ambulances, fire engines, and police vehicles. Emergency vehicle recognition will require a suitable labelled dataset and fine-tuning. [Ultralytics COCO classes](https://docs.ultralytics.com/datasets/detect/coco/)

The evaluation plan distinguishes three modes. Recorded video measures detection quality, closed-loop SUMO simulation measures the effect of control policies, and video-event replay demonstrates integration.

## Technology stack

| Layer | Preferred technology | Intended role |
| --- | --- | --- |
| Frontend | React.js, Vite, JavaScript, Tailwind CSS, Recharts | Dashboard shell now, charts after observation import |
| Backend | Node.js, Express.js | Local REST API now, worker lifecycle and validation later |
| Database | MongoDB Atlas, Mongoose | Future run history, traffic summaries, emergency events and decisions |
| AI | Python, Ultralytics YOLO26n, OpenCV, PyTorch | Offline video decoding, detection and frame metrics |
| Simulation | SUMO, TraCI | Road network, traffic movement, signal control and evaluation |
| Development | Git, GitHub, VS Code | Future version control, collaboration, editing |

Dependency manifests specify version ranges. Record the resolved versions during the first approved setup.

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
|-- simulation/                       # networks/, routes/, traffic_signals/, tests/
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

Tracking, simulation, and other planned modules use `.gitkeep` placeholders. The original inspection report and research notes document the project's starting point.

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
.\.venv\Scripts\python.exe .\ai-engine\main.py --input '.\ai-engine\samples\traffic.mp4' --weights '.\ai-engine\models\yolo26n.pt' --confidence 0.25 --imgsz 640 --output-dir '.\ai-engine\outputs' --low-max 5 --medium-max 15
```

Each run creates a new `run-*` directory with these outputs.

- `annotated.mp4` shows bounding boxes, class labels, confidence scores, the visible vehicle count, and the density label.
- `frames.csv` records total and per-class counts for every processed frame.
- `detections.csv` records each detection's class, confidence, and bounding box coordinates.
- `run.json` records the settings and frame count after a successful run.

The visible vehicle count measures detections in a single frame. A vehicle can contribute to the count in consecutive frames. Counting unique vehicles that cross a line will require tracking IDs and line-crossing logic. The default density proxy is **low** for 0–5 visible vehicles, **medium** for 6–15, and **high** for 16 or more. These thresholds are configurable and await calibration against traffic data.

### Backend and dashboard

Open two PowerShell terminals at the project root. Start the backend in the first terminal.

```powershell
Set-Location .\backend
npm.cmd install
npm.cmd run dev
```

Start the frontend in the second terminal.

```powershell
Set-Location .\frontend
npm.cmd install
npm.cmd run dev
```

Once both servers are running, open the [dashboard](http://127.0.0.1:5173). The API listens on port `3001` by default. [Check API health](http://127.0.0.1:3001/api/health)

`GET /api/health` reports API availability. `GET /api/traffic/latest` returns `awaiting_data` until observation import is implemented. An `.env` file is optional with the default configuration. To change the API port, set `PORT` in the backend's `.env` and update `TRAFFIC_API_TARGET` in the frontend's `.env`. Both directories include an `.env.example`.

### Tests

Run these commands from the project root. The Python tests use the standard library and mocked detection and video adapters. The backend tests require Express, and the frontend build requires the frontend dependencies.

```powershell
Push-Location .\ai-engine
python -B -m unittest discover -s tests -v
Pop-Location
npm.cmd --prefix .\backend test
npm.cmd --prefix .\frontend run build
```

## Documentation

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
| 2: General vehicle baseline | Manual frame validation, dashboard import, then tracking and line crossings | Manual-label comparison, latency and failure notes |
| 3: Emergency recognition | Dataset audit, custom classes, temporal confirmation | Held-out precision/recall, false alerts and missed events |
| 4: Single intersection | SUMO fixed-time baseline, then priority state machine | Repeatable runs, clearance and timeout checks |
| 5: Coordination | Small corridor, conflicting requests, downstream queues | Paired comparisons and normal-traffic delay analysis |
| 6: Dashboard and persistence | React/Express/Mongoose integration | Event validation, reconnect and failure tests |
| 7: Evaluation and report | Ablations, repeated seeds, limitations, demonstration | Reproducible results and evidence-backed conclusions |

## Current boundaries

The current implementation covers offline video processing and a local dashboard and API. Dependency installation and asset acquisition are pending approval. Atlas connectivity, custom training, emergency vehicle detection, SUMO integration, and signal control are planned milestones.
