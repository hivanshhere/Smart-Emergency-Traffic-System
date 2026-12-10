# SUMO dashboard integration

```mermaid
flowchart LR
    R["React SUMO Simulation view"] <-->|"Loopback REST and polling"| E["Express simulation service"]
    E -->|"Owned stdin stop command"| P["Python live worker"]
    P -->|"JSON lines on stdout"| E
    P <-->|"TraCI simulation steps and state"| S["SUMO or SUMO-GUI"]
```

The simulation service has its own routes and a single managed worker slot. It validates mode, seed and GUI selection, then spawns a fixed Python entry point with an argument array. The worker uses the existing scenario and calls the same simulation loop and emergency priority controller as the command-line experiments. The browser and Node never send commands to a traffic light directly. [Node subprocess API](https://nodejs.org/api/child_process.html) · [TraCI Python interface](https://sumo.dlr.de/docs/TraCI/Interfacing_TraCI_from_Python.html)

Python sends health, state, result and failure JSON lines on stdout. Diagnostic messages use stderr. Node buffers incomplete lines, ignores malformed or oversized messages, and accepts state only for the current job and matching mode and seed. React polls state about once per second while a job is active, at most one poll at a time. The canvas uses lane polylines and junction bounds from the scenario network, and projects the ambulance's TraCI coordinates into that space.

The stop route writes a stop command and closes the worker's stdin. The Windows-compatible reader sets an event, and the simulation loop observes it between steps, closes TraCI, waits for SUMO, and saves the partial summary. Stdin EOF also requests a stop. If startup or telemetry times out, the service requests the same cooperative stop. A delayed close leaves the job slot reserved. The API returns a bounded stop timeout and continues to report its state until the owned worker exits.

Express and Vite bind to loopback. The installed SUMO binary opens a temporary TraCI TCP listener that was observed binding to the IPv4 wildcard address. The worker connects locally and waits for that SUMO process to exit. Running the demo assumes the host's existing inbound network protections stay in place. The latest job, snapshot and result remain in memory until replaced or the API restarts. Run files persist in fresh subfolders under `simulation/results/dashboard/`. See the [REST contract](../simulation/live_state_api.md) and [demo guide](../simulation/dashboard_demo_guide.md).
