# University mentor demo

From the project root, open two PowerShell terminals with the existing dependencies and installed SUMO environment.

```powershell
# Terminal 1
npm.cmd --prefix .\backend start

# Terminal 2
npm.cmd --prefix .\frontend run dev
```

1. Open the [Smart Traffic Monitor](http://127.0.0.1:5173/). Show the existing **Video monitoring** view, then click **SUMO Simulation**.
2. Choose **Fixed-Time Baseline**, seed **42** and **Headless**. Start the run. Show the live signal labels and the simulated ambulance marker when it departs around simulation time 120 s.
3. Let the baseline finish or use **Stop Simulation**. A graceful stop displays **Stopped** and the partial counts. Wait for the job to finish before starting the next mode.
4. Choose **Emergency Priority**, seed **42** and **SUMO-GUI**. Start the run. The native SUMO-GUI window shows the same simulation. Keep the browser visible to show the actual signals, ambulance lane and position, and event timeline.
5. Around simulation time 129 s, show the request event. Then show the yellow and all-red records, the separate applied green at about 137 s, passage and the return to the fixed cycle. These are seed-42 reference times. Use the timestamps displayed by the current run during the demo.
6. Show the final run summary or demonstrate **Stop Simulation** again. The worker closes its own native GUI along with the simulation.

The dashboard reports the current run. Use the separate [five-pair experiment report](performance_comparison.md) if your mentor asks for the measured baseline versus priority comparison. [API reference](live_state_api.md)

## Verified local demo

Seed 42 completed through the dashboard API in headless fixed-time mode and in SUMO-GUI emergency-priority mode. Both runs returned 232 arrivals. Ambulance travel times were 104 s and 45 s respectively. The browser showed actual coordinates, directional light states and the priority timeline. It also exercised mode and seed selection, invalid seed validation, Start and Stop on real jobs. Both controllers saved partial results after a headless stop test. A separate browser test stopped a SUMO-GUI fixed-time run at 6 s and displayed 3 inserted, 0 arrived and 3 remaining. Generated run and test evidence remains local under the Git-ignored `simulation/results/` directory.
