# Environment audit

Snapshot taken on 11 December 2026 IST with the existing Windows workspace and dependencies.

| Component | Observed |
| --- | --- |
| OS and hardware | Windows 11 build 26320, x64, AMD Ryzen 7 5825U, 16 logical CPUs, about 15.34 GiB RAM visible to the OS |
| Python | Project `.venv\Scripts\python.exe`, CPython 3.14.3 AMD64, 64-bit |
| AI packages | Ultralytics 8.4.220, lap 0.5.14, OpenCV 4.14.0.94 package / 4.14.0 runtime, PyTorch 2.15.0+cpu, torchvision 0.29.2, NumPy 2.5.5 |
| PyTorch device | CPU build, CUDA unavailable |
| Python dependency check | `python -m pip check` reported no broken requirements |
| Node and npm | Node 24.14.0 and npm 11.12.0 |
| Backend | Express 5.3.0 |
| Frontend | React 19.3.1, React DOM 19.3.1, Vite 7.3.8, Tailwind CSS 4.3.5, Recharts 3.11.2 installed |
| SUMO | Eclipse SUMO 1.29.0; `sumo.exe` and `sumo-gui.exe` available |
| SUMO_HOME and TraCI | `C:\Program Files\SUMO\`; `traci` and `sumolib` imported from the SUMO installation's `tools` directory |
| Model and videos | Existing local YOLO26n weights, 5,544,453 bytes. Highway sample, 11,132,231 bytes. Urban clip, 11,482,139 bytes. Both clips processed locally. |

Node and Python dependency manifests were checked against the active environment. Recharts remains installed but has no active source import in the current dashboard. The standalone and live SUMO commands rely on a machine-local SUMO installation and an import path for the tools bundled with it. The backend resolves the project virtualenv relative to the repo and accepts `AI_PYTHON` and `SIMULATION_PYTHON` overrides. Vite accepts a `TRAFFIC_API_TARGET` override. The default HTTP binds were confirmed as loopback. The external native TraCI listener has a separate binding documented in [QA-03](bug_registry.md#qa-03--native-traci-socket-listens-on-all-ipv4-interfaces).

No dependencies were installed or upgraded during this audit. Historical model files, clips and reports were retained.
