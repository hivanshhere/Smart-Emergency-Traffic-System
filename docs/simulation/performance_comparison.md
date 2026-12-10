# Emergency priority performance comparison

Five same-seed pairs completed in SUMO 1.29.0 on Windows x64. Within each pair, the network, demand, configuration and seed were identical. The ambulance departed at t=120 s on `W_in → E_out` in all ten runs. Every run finished with **232 arrivals, zero vehicles remaining, zero observed collisions and zero teleport starts**. Signal traces were checked for direct conflicting greens and for the minimum yellow and all-red intervals. All five priority runs confirmed passage and returned to the fixed cycle. [Method](experiment_methodology.md)

## Ambulance results by seed

| Seed | Fixed-time travel (s) | Priority travel (s) | Time saved (s) | Waiting, fixed → priority (s) | Request / applied green (simulation s) |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 42 | 104 | 45 | 59 | 62 → 3 | 129 / 137 |
| 43 | 104 | 46 | 58 | 63 → 4 | 129 / 137 |
| 44 | 103 | 44 | 59 | 63 → 4 | 129 / 137 |
| 45 | 103 | 43 | 60 | 63 → 4 | 129 / 137 |
| 46 | 100 | 40 | 60 | 62 → 2 | 128 / 136 |
| **Mean** | **102.8** | **43.6** | **59.2** | **62.6 → 3.4** | **128.8 / 136.8** |

Request-to-green was **8 s** in each trial. The mean per-seed travel-time reduction was **57.61%**. Total and approach waiting are separate measures and matched in these runs. In seed 42, the controller applied north yellow at t=129, all-red at t=132 and west green at t=137. It observed lane entry at t=148, confirmed the ambulance's rear clear at t=151, then applied west yellow at t=151 and all-red at t=154. It restored the north phase at t=159.

## Ordinary traffic trade-offs

| Metric, paired seed means | Fixed-time | Emergency priority | Priority minus fixed-time |
| --- | ---: | ---: | ---: |
| Waiting per arrived vehicle (s) | 83.79 | 88.90 | +5.11 |
| Time loss per arrived vehicle (s) | 100.82 | 106.85 | +6.03 |
| Travel time per arrived vehicle (s) | 131.52 | 137.55 | +6.03 |
| Mean inbound queue (vehicles) | 30.83 | 32.50 | +1.67 |
| Peak inbound queue (vehicles) | 60.8 | 59.6 | −1.2 |
| Throughput during the common 420 s window (vehicles/hour) | 1,290.86 | 1,280.57 | −10.29 |
| Ordinary vehicles arrived by end | 231 | 231 | 0 |
| Ordinary vehicles remaining by end | 0 | 0 | 0 |

The ambulance gained time in all five pairs. Ordinary waiting increased in all five, even though the mean of the per-run peak queues was slightly lower. The peak reflects a single sampled moment per run, while the mean queue reflects every sample in the common window. Per-seed CSVs and comparison charts are generated locally under the Git-ignored `simulation/results/` directory.

## Timeout and repeatability checks

A separate seed-42 run with a one-second green limit logged timeout at t=138, recovery yellow, all-red, and restoration at t=146. It completed without a collision or teleport. Ambulance travel was **136 s**, compared with **104 s** under the fixed-time seed-42 baseline. This stress run demonstrates that a recoverable priority timeout can still increase ambulance delay. Raw run logs are generated locally under the Git-ignored results directory.

Automated tests covered route and lane validation for all 12 movements, refusal of a direct conflicting green, clearance holds, exit confirmation, timeout, duplicate-request handling, cancellation and recovery. Real SUMO ran the seed-42 pair twice and reproduced the phase histories and metrics. The study covers one junction, one scheduled ambulance and one traffic demand pattern. It does not establish performance under multiple requests or other junction geometries.
