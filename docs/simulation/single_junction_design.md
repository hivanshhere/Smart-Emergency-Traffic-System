# Single-junction design

`J0` is a four-way signalized junction centred at (200 m, 200 m). Each boundary node `N`, `E`, `S` and `W` is 200 m from the centre. The generated external lanes are 189.60 m long after accounting for the junction area. Each approach has two lanes inbound and two outbound. The posted speed is 13.89 m/s (approximately 50 km/h).

## Edges, lanes and controlled links

Edges ending in `_in` travel toward `J0` and edges ending in `_out` travel away. Lane IDs append `_0` or `_1` to an edge ID, for example `W_in_0`. Lane 0 serves right and straight movements into outbound lane 0. Lane 1 serves protected left turns into outbound lane 1. U-turns are omitted.

| Approach | Right turn | Straight | Left turn |
| --- | --- | --- | --- |
| `N_in` | `W_out` · link 0 | `S_out` · link 1 | `E_out` · link 2 |
| `E_in` | `N_out` · link 3 | `W_out` · link 4 | `S_out` · link 5 |
| `S_in` | `E_out` · link 6 | `N_out` · link 7 | `W_out` · link 8 |
| `W_in` | `S_out` · link 9 | `E_out` · link 10 | `N_out` · link 11 |

`build_single_junction.py` generates plain node, edge and lane-connection XML, then runs the installed `netconvert`. It reads the generated connection indices and junction conflict matrix via `sumolib`, checks each pair of movements that would share a green, and derives the phase strings. A second `netconvert` pass embeds the fixed-time program. The script verifies the final links and phases before writing the versioned network. [SUMO network input format](https://sumo.dlr.de/docs/Networks/PlainXML.html)

## Signal program

Program `0` serves N → E → S → W. Each approach gets **20 s protected green**, **3 s yellow**, and **5 s all-red clearance**. That makes **12 phases** in a **112 s cycle**. During green, both opposing and cross approaches are red. Every approach change passes through yellow and all-red. These timings are assumptions for the simulated junction. [SUMO traffic light programs](https://sumo.dlr.de/docs/Simulation/Traffic_Lights.html)

## Demand and ambulance

The route file defines all 12 movements. Scheduled flows introduce cars on all approaches, buses on the north and east approaches, and trucks on the south and west approaches. Departures use the best lane for the configured route. A single `ambulance_0` is scheduled at t=120 s on `W_straight` (`W_in → E_out`). Its SUMO class is `passenger`, the GUI shape identifies it as an emergency vehicle, and the blue-light behavior is disabled. This keeps ordinary lane and red-light behavior in the baseline. [SUMO emergency behavior](https://sumo.dlr.de/docs/Simulation/Emergency.html)

To regenerate to a new path from the repository root, use the existing project environment:

```powershell
.\.venv\Scripts\python.exe -B .\simulation\scripts\build_single_junction.py --output .\simulation\results\regenerated-single-junction.net.xml
```

[Scenario configuration and run commands](../../simulation/README.md)
