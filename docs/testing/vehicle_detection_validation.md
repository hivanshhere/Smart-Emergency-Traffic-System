# Vehicle detection validation

## Coverage

| Condition | Video | Coverage |
| --- | --- | --- |
| Normal, free-flowing highway | `vehicles.mp4` | 21.52 s, 538 frames processed, six foreground frames visually reviewed |
| Normal, same camera and footage | `traffic-test-3s.mp4` | 3.00 s, 75 frames processed for a repeatability and runtime check |
| Heavy traffic | Awaiting local video | No benchmark or reference labels |
| Mixed traffic with motorcycles, buses and trucks | Awaiting local video | No benchmark or reference labels |

The two local files share the same source recording. The condition label describes the visible free-flowing clip. It does not establish a calibrated traffic state. [Roboflow Supervision sample source](https://supervision.roboflow.com/latest/assets/)

## Reproduce the workflow

1. Run the existing detector on the local clip. Give each clip its own run and keep the resulting run directory.
2. Use `prepare` with the exact same source file and run directory. It extracts unannotated frames at the midpoints of evenly spaced groups of processed frames and generates blank count and box CSVs. Each output is saved in a new sample directory.
3. Review the raw frames before opening prediction exports. Enter all four class counts and a reviewer identifier in `ground_truth_counts.csv`. Enter `0` for a confirmed absence and leave an unreviewed row blank. Use `docs/testing/ground_truth_template.csv` if recording counts separately. Frame indices are zero-based. Timestamps are for reference.
4. To score detections, set `boxes_complete=yes` only for frames with a complete box review. Put every annotated vehicle in the box CSV with its frame index, COCO vehicle class and original-pixel `x1,y1,x2,y2`. An entirely empty reviewed frame has zero counts, `boxes_complete=yes`, and no box rows. The evaluator verifies box totals against manual counts.
5. Run `compare`. Omit `--boxes` for a count-only review and leave the box-completion flags blank or `no`. A successful comparison saves a new report for the dashboard. The dashboard reads the most recent review from `ai-engine/outputs/validation/reports/`.

```powershell
.\.venv\Scripts\python.exe .\ai-engine\main.py --input .\ai-engine\samples\vehicles.mp4 --output-dir .\ai-engine\outputs\benchmarks
.\.venv\Scripts\python.exe .\ai-engine\validate.py prepare --video .\ai-engine\samples\vehicles.mp4 --run '<detector run directory>' --condition normal --camera highway-overpass --samples 6 --roi 0 1000 3840 2160
.\.venv\Scripts\python.exe .\ai-engine\validate.py compare --sample '<sample directory>' --counts '<reviewed counts CSV>' --boxes '<reviewed boxes CSV>' --iou 0.5
```

Use `--condition heavy` or `--condition mixed` for the corresponding additional footage. Without `--roi`, the evaluation covers the entire frame. An ROI uses `left top right bottom` in source pixels. Include a vehicle if the center of its visible box lies inside the region. Use the same rule for clipped and partially occluded vehicles and document uncertain labels.

## Foreground pilot

Codex visually reviewed the raw frames using a coordinate grid and estimated boxes by eye. The region covered both foreground carriageways from pixel row 1,000 to the bottom of the 3,840 × 2,160 frame. A separate human reviewer has yet to confirm the annotations.

| Frame index | Time (s) | Manual car / truck | YOLO car / truck | Absolute total error |
| ---: | ---: | ---: | ---: | ---: |
| 44 | 1.76 | 4 / 1 | 4 / 1 | 0 |
| 134 | 5.36 | 0 / 0 | 0 / 0 | 0 |
| 224 | 8.96 | 1 / 0 | 1 / 0 | 0 |
| 313 | 12.52 | 1 / 0 | 1 / 0 | 0 |
| 403 | 16.12 | 1 / 1 | 1 / 1 | 0 |
| 493 | 19.72 | 1 / 1 | 1 / 1 | 0 |

Total-count MAE was **0.00 vehicles per reviewed frame**. Per-class MAE was also 0.00. Bus and motorcycle both had zero manual instances and zero predictions in the reviewed region, so their error values give no evidence about detection ability for those classes.

At confidence 0.25 and IoU ≥ 0.50, same-class boxes were matched one-to-one in descending prediction confidence. There were **11 true positives, 0 false positives and 0 false negatives**, giving **100% precision and recall for this pilot**. The matches cover eight car and three truck appearances. Bus and motorcycle precision and recall are undefined for these frames. These results cover six foreground frames from one camera and a single reviewer. Box precision and recall require actual box annotations. [Ultralytics metric definitions](https://docs.ultralytics.com/guides/yolo-performance-metrics/)

Absolute counting error is the absolute difference between the manual and predicted totals or class counts for one frame. MAE averages these errors across reviewed frames and is emitted only for two or more reviewed frames. Two frames are enough to compute a descriptive mean. Reliability claims require diverse independently reviewed footage.

The local pilot evidence is in `ai-engine/outputs/validation/sample-3143rhm_/`, including the raw frames, reviewed count CSV and reviewed box CSV. The JSON comparison is saved under `ai-engine/outputs/validation/reports/`. The CLI validation workflow does not change the detector checkpoints or previous run files.
