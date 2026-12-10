# Single-junction paired experiment methodology

Each seed pairs one fixed-time run with one emergency-priority run on the original four-way network. Both use the same network XML, demand XML, configuration, seed, one-second simulation steps and 900 s cap. The runner fingerprints all three input files and stops if they change during the experiment. The predefined ambulance has the same scheduled departure and `W_straight` route. The comparator checks the actual ambulance departure, route, completion, seed and SUMO version before calculating gains. Both simulations share the same observation and reporting loop.

| Measure | Definition |
| --- | --- |
| Ambulance departure, arrival, travel and waiting | SUMO tripinfo. Travel savings are baseline duration minus priority duration. Percentage savings use the baseline duration as denominator when positive. |
| Intersection waiting | One second per sample where the ambulance is within the configured approach distance of its next `J0` link and speed is below 0.1 m/s. Both policies use the same distance. |
| Request-to-green | TraCI-acknowledged priority green time minus logged request time. A verified passage and restoration flag is recorded separately. |
| Ordinary waiting, travel and time loss | Means over arrived cars, buses and trucks. Time loss is SUMO's delay relative to ideal travel speed. |
| Ordinary queue | Total cars, buses and trucks below 0.1 m/s across the four inbound edges. Mean and peak use post-step snapshots 1–420 s, the same 420-second observation window. |
| Ordinary throughput | Ordinary arrivals with SUMO arrival timestamp below 420 s, scaled to vehicles/hour over the same fixed window. |
| Completion | Inserted, arrived and remaining counts plus collisions, teleports and reason for an invalid or limited run. |

A positive ordinary-metric delta means the priority value was higher. The impact depends on the metric. Queue size, waiting, time loss and travel time generally benefit from lower values. Throughput is reported alongside arrival completion and the simulation horizon. Timing comparisons are limited to this network, demand and five stated seeds. [SUMO tripinfo fields](https://sumo.dlr.de/docs/Simulation/Output/TripInfo.html)

Each command uses a newly named experiment directory. Per-run JSON and CSVs are under `simulation/results/fixed_time/` and `simulation/results/emergency_priority/`. The comparison directory contains paths to both runs, input hashes, per-seed rows and the chart. [Execution commands](../../simulation/README.md)
