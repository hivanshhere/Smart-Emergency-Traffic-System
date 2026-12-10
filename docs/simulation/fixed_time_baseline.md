# Fixed-time baseline verification

The standalone scenario was generated with netconvert and executed with SUMO and SUMO-GUI **1.29.0** on Windows x64. Netgenerate 1.29.0 was also available. The runner used the repository `.venv` and TraCI from the installed SUMO tools. Both full runs used seed **42**, one-second simulation steps, the static `J0` program and the same demand file.

| Measured item | Headless | SUMO-GUI |
| --- | ---: | ---: |
| Simulation time | 721 s | 721 s |
| Vehicles inserted / arrived / remaining | 232 / 232 / 0 | 232 / 232 / 0 |
| Car / bus / truck / ambulance arrivals | 211 / 10 / 10 / 1 | 211 / 10 / 10 / 1 |
| Junction collision vehicle observations | 0 | 0 |
| Teleport starts | 0 | 0 |
| Ambulance departure / arrival | 120 s / 224 s | 120 s / 224 s |
| Ambulance travel / waiting time | 104 s / 62 s | 104 s / 62 s |

TraCI observed the ambulance on `W_in → :J0_10 → E_out`. It recorded 58 one-second samples with speed below 0.1 m/s and the next signal red. SUMO's waiting-time value also covers other stopped intervals along the trip. Run summaries and CSV evidence are generated locally under the Git-ignored `simulation/results/` directory.

Direct SUMO loading passed. The runner advanced SUMO locally via TraCI, read active vehicles, positions and the current traffic-light state after each step, and closed the connection before parsing the trip output. Phase samples checked all 12 phases and their scheduled switch times. The first yellow appears in the post-step sample at t=21 s, while SUMO's preceding sample reports the configured switch at t=20 s. [TraCI Python interface](https://sumo.dlr.de/docs/TraCI/Interfacing_TraCI_from_Python.html)

SUMO-GUI reported `View #0`, rendered the same network with vehicles, and completed the full run. Vehicle, position and phase CSVs were byte-identical between headless and GUI modes. A separate check captured the GUI during traffic movement; generated captures remain in the Git-ignored results directory.

The tests regenerate the versioned network, check lanes and routes, validate compatible green movements and clearance phases, and exercise real TraCI execution and a deliberate time limit. See the simulation README for commands. The geometry, demand and phase lengths are inputs for controlled simulation comparisons. [Simulation README](../../simulation/README.md)
