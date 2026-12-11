# Bug registry

| ID | Severity | Module | Status |
| --- | --- | --- | --- |
| QA-01 | High | Video Analysis counting-line configuration | Fixed and browser-verified |
| QA-02 | High | Express video job completion and artifacts | Fixed and regression-tested |
| QA-03 | High on shared networks | Native SUMO TraCI listener | Open |
| QA-04 | Low | Operator documentation | Corrected and checked in the browser |

## QA-01 · Counting line silently resets across navigation

Set a vertical counting line at 63% in Video Analysis. Open Overview or Project Information, then return. Before the fix, the same analysis session showed Horizontal at 50%. The page-owned line state was recreated when the router switch unmounted Video Analysis. Running after the reset could use a different crossing geometry from the operator's selection.

Moved the draft line into the existing analysis hook, which lives above the navigation switch. The explicit Reset session action resets both the job and its line settings. The worker receives the same orientation and normalized position.

Browser regression reproduced the failure, then observed `vertical,63` after navigation on the fixed build. It uploaded a local clip, completed a tracking run and checked the resulting “Vertical line · 63% from the left” label. A subsequent corrupt clip cleared the prior preview. Reset restored Horizontal at 50%.

## QA-02 · Incomplete worker outputs published as completed

The regression fixture writes valid metadata, a preview and the other required files while leaving out `tracks.csv`. The original service returned completed and advertised the missing file. The previous decision depended on metadata alone.

The service now checks each required artifact for a regular nonempty file before publishing the job result. A missing artifact produces a failed job with a specific message. The last successful result and partial files on disk remain available through their existing mechanisms.

The new HTTP assertion failed before the change with actual status `completed`. It passes after the change and confirms HTTP 409 for the failed job's results and preservation of the previous successful latest result. A real browser job completed on the patched backend with all normal artifact links.

## QA-03 · Native TraCI socket listens on all IPv4 interfaces

Start a fixed-time headless, emergency-priority headless, or native SUMO-GUI run. Inspect TCP listeners owned by the SUMO child PID. All three audited modes showed `0.0.0.0` for the native TraCI socket. Express and Vite each listened on `127.0.0.1`. The SUMO child socket disappeared after every audited stop.

The installed SUMO 1.29.0 native server uses its own TCP listener. The TraCI Python client connecting to localhost does not change where that server binds. The installed binary's TraCI options list the remote port and expected client count and expose no bind-address option there. This result establishes a wildcard bind. Off-machine reachability depends on host and network policy and was untested. [Official SUMO TraCI startup documentation](https://sumo.dlr.de/docs/TraCI/index.html) · [Official SUMO options](https://sumo.dlr.de/docs/sumo.html#traci_server)

This issue remains open. The existing binary and Windows settings were preserved under the approved scope. A candidate mitigation needs an approved network isolation or runtime change and verification in headless and GUI modes.

## QA-04 · README used a retired control label

The operator instructions asked for “Start AI processing”, while the dashboard uses “Start analysis” and opens the track-level charts and CSVs via “View vehicle analytics”. Updated the instructions to match the currently verified controls and export locations. The browser workflow in QA-01 exercised both buttons.
