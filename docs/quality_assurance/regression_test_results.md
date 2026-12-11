# Regression test results

## Test runs

| Suite | Command from the repository root | Final result |
| --- | --- | --- |
| AI video, model readiness/error cases, density and validation, ByteTrack, counting and evaluation | `Push-Location .\ai-engine`; `..\.venv\Scripts\python.exe -B -m unittest discover -s tests`; `Pop-Location` | 30 passed. The ByteTrack runtime test exercises real association with an empty frame. Model and controller algorithms were unchanged by the fixes. |
| SUMO network, baseline, priority and live reporting | `.\.venv\Scripts\python.exe -B -m unittest discover -s .\simulation\tests -v` | 16 passed. Includes actual seed-42 repeats, network regeneration, movement and foe checks, clearance, timeout, recovery and live snapshot tests. |
| Express REST API and simulation service | `npm.cmd --prefix .\backend test` | 7 passed after the fix. Before the fix the new incomplete-artifact assertion failed as expected. |
| Vite production bundle | `npm.cmd --prefix .\frontend run build` | Passed after the fixes. Frontend package has no automated test script. |
| Browser and real service integration | [Integration cases](integration_test_results.md) | Actual browser actions and real workers exercised. Browser layout pass covered 24 page and viewport combinations. |
| Git whitespace check | `git diff --check` | Passed. |

## Browser regression for counting-line navigation

1. Open Video Analysis. Select Vertical and enter 63 as the position.
2. Open Project Information and return to Video Analysis. Expect Vertical and 63.
3. Upload a local traffic clip and run tracking. Open View vehicle analytics. Expect “Vertical line · 63% from the left”.
4. Select another clip and verify that old controls for completed artifacts and the old preview are no longer visible. Start a corrupt MP4 with a valid container signature. Expect the worker's error and no previous result.
5. Select Reset session. Expect Horizontal at 50%, an empty preview, and no selected file.

The original build failed step 2. The fixed build retained the configuration through steps 2 and 3, displayed the actual corrupt-file error, and restored the default line at reset. The API incomplete-export regression is in [backend/test/api.test.js](../../backend/test/api.test.js).

## Execution notes

The first extended traffic harness used a logging function absent in this OpenCV build after the three real clips had already completed. The four format checks passed in a separate invocation. The first live SUMO harness assumed the ambulance position field was present before departure. The corrected harness handled the initial state and passed all three runs. Browser tooling interrupted one upload attempt. The browser test was completed with a 75-frame downscaled copy of the same local clip. These were test-execution issues. The fixes listed in the registry were based on separate reproduced product failures.
