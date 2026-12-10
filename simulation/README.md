# Single-junction SUMO baseline

This standalone scenario runs a fixed-time four-way junction with cars, buses, trucks and one ordinary-signal ambulance. Use the installed SUMO binaries and the project's existing TraCI-enabled `.venv`. The runner resolves `sumo` and `sumo-gui` under `SUMO_HOME\bin` or on `PATH`.

From the repository root in PowerShell:

```powershell
# Headless
.\.venv\Scripts\python.exe -B .\simulation\scripts\run_baseline.py

# Same simulation with the SUMO-GUI window
.\.venv\Scripts\python.exe -B .\simulation\scripts\run_baseline.py --gui

# Open the scenario directly in SUMO-GUI
sumo-gui -c .\simulation\config\single_junction.sumocfg --start

# Run the network and simulation tests
.\.venv\Scripts\python.exe -B -m unittest discover -s .\simulation\tests -v
```

The runner defaults to seed 42 and a 900 simulated-second limit. `--gui-delay-ms 0` removes the optional display delay. The Python-driven GUI closes when the run ends. Each run writes into a fresh, Git-ignored `simulation/results/baseline-*` directory.

| File | Contents |
| --- | --- |
| `summary.json` | Completion status, seed, SUMO version, elapsed simulated time, vehicle totals, per-vehicle trip data, phase transitions and ambulance evidence |
| `vehicles.csv` | One row per inserted vehicle, including planned route and observed arrival and travel time |
| `vehicle_positions.csv` | Active IDs, edges, lanes, positions and speeds after each step |
| `traffic_light_phases.csv` | Traffic-light ID, program, phase index, signal state and next scheduled switch |
| `tripinfo.xml` | SUMO's source for exact trip departure, arrival, duration and waiting time |

For an incomplete run, `vehicles_remaining` counts inserted vehicles that have yet to arrive. `minimum_expected_remaining` is SUMO's count of active vehicles and vehicles still expected to depart. A run reaching the time cap with vehicles pending reports `time_limit` and exits nonzero. Collision or teleport observations produce an `invalid` run.

[Network design and regeneration](../docs/simulation/single_junction_design.md) · [Verified baseline results](../docs/simulation/fixed_time_baseline.md)

## Emergency-priority experiments

From the project root in PowerShell, use the existing TraCI-enabled environment. The paired command also uses the installed Matplotlib to render the comparison chart.

```powershell
# Run the fixed-time comparison mode only
.\.venv\Scripts\python.exe -B .\simulation\scripts\run_experiments.py --mode fixed_time --seeds 42

# Run emergency priority only, with optional live SUMO-GUI
.\.venv\Scripts\python.exe -B .\simulation\scripts\run_experiments.py --mode emergency_priority --seeds 42 --gui

# Run one identical-seed pair headlessly
.\.venv\Scripts\python.exe -B .\simulation\scripts\run_experiments.py --seeds 42

# Reproduce the five paired trials
.\.venv\Scripts\python.exe -B .\simulation\scripts\run_experiments.py --seeds 42 43 44 45 46
```

Use `--approach-m`, `--yellow-s`, `--all-red-s`, `--max-green-s` and `--max-extension-s` to change the default 100 m request distance, 3 s yellow, 5 s all-red, 40 s maximum green and 15 s clearance extension limit. The original 3 s yellow and 5 s all-red are minimums for this network.

Each fixed-time run exports `baseline_summary.json` and each priority run exports `priority_summary.json`. Both export `vehicle_metrics.csv`, `signal_events.csv` and `emergency_events.csv` alongside the original per-step artifacts. Paired runs write `comparison_summary.json`, `experiment_results.csv` and a chart under `simulation/results/comparison/experiment-*`. The original fixed-time runner remains available for standalone runs.

[Priority controller](../docs/simulation/emergency_priority_controller.md) · [Signal transition design](../docs/simulation/signal_transition_design.md) · [Experiment method](../docs/simulation/experiment_methodology.md) · [Five-seed results](../docs/simulation/performance_comparison.md)
