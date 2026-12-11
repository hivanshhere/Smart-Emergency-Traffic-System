# Integration test results

Audit date 11 December 2026 IST. The HTTP and browser runs used a separate loopback API and Vite instance. No historical report was used as a foreground result. Evidence paths below refer to newly generated local run folders.

## AI video and exports

| Case | Frames | Processing FPS | Mean ms/frame | Peak visible | Confirmed track rows | Distinct IDs | Line events |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Highway detection only | 75 | 5.07 | 197.12 | 6 | — | — | — |
| Highway tracking, Horizontal 65% | 75 | 5.41 | 184.94 | 6 | 309 | 9 | 4 |
| Urban tracking, Vertical 50% | 469 | 9.53 | 104.89 | 11 | 2,129 | 89 | 7 |

Highway tracked IDs by class were 6 car, 0 motorcycle, 1 bus and 2 truck. Urban counts were 44 car, 0 motorcycle, 10 bus and 35 truck. Highway detection and tracking runs agreed on the peak observation. Confirmation rows matched real detection box/class rows. The two tracking runs had distinct run-local ID namespaces, both starting at 1. The highway and urban exports showed 3 and 75 gaps between consecutive observations of the same ID. Independent ID-switch counts remain pending.

All exported CSV rows checked had an allowed class, valid confidence and bounded box coordinates. Counts in the per-frame CSV reconciled with the detection rows. No repeated ID/frame or crossing ID/direction pair appeared. The annotated MP4 decoded to exactly the advertised frame count for each tested clip, and the JPEG previews decoded. The urban CSV reproduced the previously reviewed suspect rightward event for ID 11. Algorithmic duplicate suppression alone cannot validate physical vehicle identity or physical crossings.

The API accepted and completed MP4, MOV, AVI, MKV and WebM fixtures from local media. An upload of exactly 104,857,600 bytes, using a local clip padded with a valid MP4 free-space atom, processed all 75 frames and removed the temporary input. Closing a separate in-progress upload removed its temporary job directory and the following valid AVI completed. Tests covered a missing size header (411), a declared size above 100 MiB (413), an empty file (400), an unsupported extension or mismatched signature (415), a corrupt supported container followed by successful recovery, an invalid counting-line setting, a concurrent submission (409), and unknown jobs and unlisted artifact names (404). The route tests reject filename path components. An isolated missing Python executable returned 503 with setup guidance. The main API remained available in that failure test. Raw upload-capacity, processing and format-check JSON evidence was generated locally under the Git-ignored `ai-engine/outputs/` directory.

## SUMO reproducibility and live control

A fresh headless run used matched fixed-time and priority scenarios for seeds 42–46, the same input hashes, the same route and 120 s ambulance departure, a common 420 s measurement window, and the same 900 s maximum run time. Actual completion time varies with traffic. All ten runs delivered 232 arrivals with zero remaining vehicles, collision vehicle events or teleport starts. Each priority run recorded confirmed passage and resumed normal operation.

| Seed | Fixed-time ambulance travel, s | Priority ambulance travel, s | Saved, s |
| ---: | ---: | ---: | ---: |
| 42 | 104 | 45 | 59 |
| 43 | 104 | 46 | 58 |
| 44 | 103 | 44 | 59 |
| 45 | 103 | 43 | 60 |
| 46 | 100 | 40 | 60 |
| Mean | 102.8 | 43.6 | 59.2 |

Ordinary mean waiting rose from 83.79 s to 88.90 s. The real seed-42 priority sequence was request and north yellow at 129 s, all-red at 132 s, west priority green at 137 s, junction entry at 148 s, clearance at 151 s, recovery all-red at 154 s and normal cycle at 159 s. Network tests checked the actual link foe matrix for the configured green phases. Timeout and duplicate request handling also ran in automated controller tests.

A separate real priority run with a one-second green limit timed out at 138 s and resumed the normal cycle at 146 s. It finished with 232 arrivals, zero collision vehicle events and zero teleport starts. Its ambulance took 136 s versus 104 s in the standard fixed-time seed-42 run. The raw timeout report and the fresh seed comparison CSV were generated under the Git-ignored `simulation/results/` directory. The checked-in [five-seed comparison](../simulation/performance_comparison.md) contains the reproducible summary.

Live Express tests started both headless modes, polled actual position and phase data, and stopped with partial results. A separate native GUI run returned `View #0` from SUMO and closed at the requested stop. Each API run owned at most one SUMO child, and none of those children remained after successful stop. A duplicate start returned 409. A noninteger or out-of-range seed returned 400. An isolated unavailable runtime returned HTTP 503 on Start, while the healthy service continued to run. Worker exit, watchdog and ownership recovery are covered by the existing backend fixture tests.

Raw fixed-time and priority live snapshots, native GUI evidence and the fresh seed comparison are local outputs and are intentionally not versioned.

## Browser checks

- All six pages showed their visible heading without document-level horizontal overflow at 1440, 1024, 768 and 390 px. Desktop collapse/expand and the narrower navigation menu were exercised.
- A 75-frame downscaled copy of the real local highway clip went through Browse, Start, completion, verified image load, correct 63% line result, Vehicle Tracking charts and export links. Actual artifact bodies were downloaded and validated through HTTP. The browser save dialog was outside this verification.
- Selecting the next clip removed the current preview immediately. A corrupt clip showed the real worker error. Reset restored the empty view and default counting line.
- Reports displayed the archived source and date, opened the SUMO comparison, and stayed outside the current-video summary. The empty-report fixture displayed the expected empty state.
- Both fixed-time and emergency-priority React runs started and stopped. The emergency browser run showed the ambulance on `E_out_0`, clearance events, priority green and normal recovery. Partial results reported a 45 s ambulance trip.
- With the API intentionally offline, the banner showed API offline, SUMO showed unavailable, and Start was disabled. With a reachable API but missing Python and SUMO workers, the browser showed the respective worker errors and disabled the controls.

## Performance and resources

Processing FPS is measured by the worker and excludes setup. User-visible polling wall times were about 20.14 s, 18.90 s and 55.49 s for the three main traffic jobs. Sampled Python peak working sets were around 974, 971 and 592 MiB respectively. The Node API peaked around 67 MiB in this sample. The video processing workload used around 38%, 41% and 46% of total logical CPU capacity during its measured interval. The same-seed experiment and other tests ran on the same machine around the same time. The individual FPS readings are workload observations and do not establish total ByteTrack overhead.

Live SUMO wall times including API polling and startup were 17.15 s for fixed-time through 144 simulation seconds, 19.60 s for priority through 166 simulation seconds, and 5.53 s for the native GUI through 34 simulation seconds. Live runs include the existing artificial step delay. Sampled headless SUMO working set was about 24 MiB, native GUI about 110 MiB, and the Python live worker about 44 MiB. These samples are separate from the offline controller benchmark.
