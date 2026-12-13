# Phase 1 final verification

**PHASE 1: READY FOR EVALUATION**

Verified on 13 December 2026 (IST) at `D:\Traffic-Control- System`. The working branch is `master` at `08ac101`, tracking `origin/master`. The working tree is clean. The earlier uncommitted-status note was superseded by that existing commit. Verification ran against that existing application commit. This report documents the freeze results.

## MongoDB Atlas and Run History

Database `smart_traffic` authenticated and returned a successful ping. The actual application wrote both new runs. Each appeared in Run History and was read directly from Atlas before deletion.

| New Phase 1 record | Exact ID | Before deletion | After deletion and restart |
| --- | --- | --- | --- |
| Recorded video | `33b67bb0-900d-44b8-a68f-77170fed6b2e` | Completed, 75 processed frames, 9 track documents and 6 event documents including 4 crossings | API 404, parent absent, 0 tracks and 0 events |
| Native SUMO, seed 121331 | `da31159e-f1ae-434e-9277-59ba3e528600` | Operator stopped after recovery, 35 event documents | API 404, parent absent, 0 tracks and 0 events |

The browser confirmation showed the exact targeted UUID. Cancel preserved the video record. After explicit approval for the two IDs, both were deleted through the dashboard and each returned its success message. The original MP4 output and the simulation summary were still present on disk.

The backend was restarted once after deletion. MongoDB came back ready. The dashboard displayed 14 remaining rows after a browser refresh, with 6 video and 8 simulation records available through the type filter. A fresh Atlas read matched the pre-test document counts and SHA-256 digests for all 14 existing runs, all 24 existing tracks and all 579 existing events. This verification left zero newly created QA records. Eight older QA records were identified in the baseline and preserved as instructed.

Invalid-ID reads returned 400 and the deleted, valid IDs returned 404. The Delete API returned 503 when tested against an isolated unavailable MongoDB endpoint. The frontend treated the approved deletions as successful only after the API acknowledged them.

## Vehicle Tracking

- Uploaded the existing 75-frame traffic clip, confirmed the same job UUID while processing, loaded the 3-second annotated WebM and verified playback advanced. The output matched the selected job and showed 9 distinct ByteTrack IDs with 4 crossings, including 1 up and 3 down.
- Verified byte-range reads for the job-specific preview, WebM, MP4, frames CSV, detections CSV, tracks CSV and crossings CSV.
- Selecting a different H.264 clip loaded its 1920 × 1080 original preview and cleared the old metrics and annotated player. It was selected for a stale-state check and required no additional stored job.
- The deliberately corrupt upload was rejected with an unsupported-container error and created no MongoDB record. A fresh Tracking session displayed its empty state.
- The original 75-frame source uses FMP4, which this browser could not play directly. The backend processed it successfully and the browser played the annotated WebM. ByteTrack IDs are tracker estimates of unique objects.

## Native SUMO-GUI

The dashboard opened the native Windows `single_junction.sumocfg - SUMO 1.29.0` window and connected to TraCI `View #0`. The dashboard displayed emergency priority and recovery for the same QA UUID. Stopping after recovery produced a saved partial run. The backend was idle after restart, with zero remaining SUMO processes.

| Simulation time | Observed transition |
| --- | --- |
| 129 s | Priority request and yellow |
| 132 s | All-red |
| 137 s | Priority green |
| 149–152 s | Ambulance entered and cleared the junction |
| 152–160 s | Recovery yellow and all-red, then fixed cycle resumed |

The direct desktop capture was occluded by another window. A standalone native-renderer replay of the same seed produced the five captures in the local QA output directory ai-engine/outputs/phase1-freeze-20261213/ and finished with 232 arrivals. The independent fixed-time headless scenario completed with 232 arrivals in 721 simulated seconds. Neither replay created an Atlas record.

- Normal traffic in SUMO-QA-01-normal.png
- Yellow in SUMO-QA-02-yellow.png
- All-red in SUMO-QA-03-all-red.png
- Priority green and ambulance in SUMO-QA-04-priority-ambulance.png
- Signal recovery in SUMO-QA-05-recovery.png

## Regression and evaluation

All 11 backend tests, 30 AI tests and 16 SUMO tests passed. The frontend production build passed. Browser checks covered Video Analysis, Vehicle Tracking, SUMO and Run History navigation and behavior. Git whitespace and clean-tree checks passed. Credentials remained in the ignored environment file. Existing reports and model weights were preserved.

No required verification is blocked. The local dashboard is ready at http://127.0.0.1:5173/. If both servers are already running, the existing dashboard can be used directly. To start them from VS Code, run each section in its own PowerShell terminal.

```powershell
# Terminal 1 — Backend
Set-Location -LiteralPath 'D:\Traffic-Control- System'
npm.cmd --prefix .\backend start

# Terminal 2 — Frontend
Set-Location -LiteralPath 'D:\Traffic-Control- System'
npm.cmd --prefix .\frontend run dev
```
