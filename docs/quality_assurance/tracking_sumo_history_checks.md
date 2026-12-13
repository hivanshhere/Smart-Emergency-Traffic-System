# Vehicle tracking, SUMO-GUI and Run History checks

## Branch and initial state

The starting checkout was clean on `master` at `dcd714c`, tracking `origin/master`. The remote default reference points to `origin/master`.

## Vehicle Tracking

The tracking page already shared Video Analysis state, but it rendered only backend summaries. It had no video player and no distinct view for the selected file, active processing or failure. The analysis hook continues to use the job ID returned by the upload endpoint. Tracking only renders a report whose job ID matches the current session. Choosing another file clears the previous report and cancels previous requests.

The original preview uses a browser object URL. The existing worker also produces an optional VP8 WebM at up to 1280 pixels for the browser. The backend exposes it inline at `/api/traffic/jobs/:id/artifacts/playback` and supports byte ranges. MP4, frame CSV, detections CSV, tracks CSV and crossings CSV continue to use their existing routes. Older jobs may have only the annotated peak image and MP4 download. Some original codecs may not play directly in the browser.

| Browser test | Observed result |
| --- | --- |
| Open Vehicle Tracking with no selection | Empty state directs the user to Video Analysis |
| Short clip | Same job in both pages, 75 frames, 9 ByteTrack IDs, 4 crossings, 3 s annotated WebM with play and pause |
| Second clip | Original 1920 × 1080 preview decoded. Prior metrics and player cleared. New job produced 203 frames, 3 IDs and 1 crossing. |
| Corrupt clip | Job reported processing failure. Prior metrics did not appear. |
| File exports | Every reported artifact returned bytes from the exact job-specific URL for both successful clips. |

## Native SUMO-GUI

Both installed executables reported SUMO 1.29.0. A direct launch using the project's configuration opened the real junction. The default whole-network view made signals small. The dashboard-launched GUI could remain behind other Windows applications even when TraCI had connected. The worker also discarded native stderr and surfaced a generic error on exit.

The dashboard worker now owns one native SUMO process and one TraCI connection. Windows GUI mode explicitly opens a maximized window and attempts to bring it to the front. The native camera centers on junction J0 at 220% zoom. The API reports its connected native view only after TraCI finds it. The worker reports native failures and closes its owned process. The dashboard explains where to find the separate Windows window. Windows focus rules can still require selecting SUMO-GUI from the taskbar.

The dashboard started native emergency priority and displayed `View #0` and its live timeline. Stop produced a stopped result and closed the view on a subsequent run. Terminating the QA native process produced `SUMO-GUI: Connection closed by SUMO.` and the dashboard reported failure. A subsequent fixed-time headless run started and stopped normally. A repeated start request returned 409 while the native session was active.

The native renderer captured five points during one actual TraCI run, ID `2ebcd5e3-0ff6-4b69-95b6-48b9ca282404`. That run finished with 232 arrivals. The database timeline recorded these simulation times.

| Time | Event |
| --- | --- |
| 128 s | Emergency request and yellow |
| 131 s | All-red clearance |
| 136 s | Priority green |
| 147 s | Ambulance entered the junction |
| 150 s | Ambulance cleared and recovery yellow began |
| 153 s | Recovery all-red |
| 158 s | Fixed cycle resumed |

The native screenshots are local QA artifacts under `ai-engine/outputs/tracking-sumo-history-check/`.

- Normal traffic in `SUMO-QA-01-normal.png`
- Yellow in `SUMO-QA-02-yellow.png`
- All-red in `SUMO-QA-03-all-red.png`
- Priority green and ambulance passage in `SUMO-QA-04-priority-ambulance.png`
- Recovery in `SUMO-QA-05-recovery.png`

## History management

`DELETE /api/history/runs/:id?kind=video|simulation` validates the run ID and type. The confirmation shows the name, type, UUID and file retention policy. A finished run and MongoDB child records with its exact run ID are removed in one transaction. The UI removes the row after the database confirms success. Active records are protected. Missing records return 404, malformed parameters return 400, and unavailable MongoDB returns 503. Generated artifacts remain on disk. Removing a History record removes its persistent download mapping.

The browser dialog showed the intended QA UUID and Cancel left the record visible. The live API returned 400 for an invalid ID and 404 for an absent ID. The test suite verified the unavailable-database response. A live deletion and the persistence check after restart are pending approval for the selected QA record.

## Automated results

11 backend tests, 30 AI tests and 16 simulation tests passed. The frontend production build and Git whitespace check passed. No package, weight, database credential, route network or priority controller change was needed.
