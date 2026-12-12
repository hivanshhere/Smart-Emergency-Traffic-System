# Tracking validation

## Runtime and footage

On 9 December 2026, `lap==0.5.14` was installed with approval into the existing CPython 3.14.3 AMD64 project environment. Its import and a native `lapjv` assignment succeeded. `main.py --check --track` loaded YOLO26n and the bundled Ultralytics 8.4.220 `bytetrack.yaml`. PyTorch 2.15.0 CPU and OpenCV 4.14.0.94 were retained. [Windows x64 wheel](https://pypi.org/project/lap/0.5.14/#files)

The highway source was `ai-engine/samples/traffic-test-3s.mp4` (75 frames, static camera, horizontal line at 65% of frame height). The urban source was `dataset/3759222-hd_1920_1080_30fps.mp4` (469 frames, camera pans in the second half, vertical line at 50% of frame width). Both local clips completed in both modes. Their detection and frame-count CSVs were byte-identical within each pair. [Matched settings and performance](performance_results.md#matched-yolo26n-and-bytetrack-runs)

## Tracking observations

| Source | Confirmed track observations | Distinct IDs (car / motorcycle / bus / truck) | Crossing IDs | Events |
| --- | ---: | ---: | ---: | --- |
| Highway | 309 | 9 (6 / 0 / 1 / 2) | 4 | 4 (1 up, 3 down) |
| Urban | 2,129 | 89 (44 / 0 / 10 / 35) | 6 | 7 (6 left, 1 right) |

| Source | Same-ID observations on adjacent frames | Internal gaps | IDs with gaps | Longest gap | IDs with a model class change |
| --- | ---: | ---: | ---: | ---: | ---: |
| Highway | 297 of 300 same-ID observation pairs | 3 | 1 | 6 frames | 1 |
| Urban | 1,965 of 2,040 same-ID observation pairs | 75 | 26 | 24 frames | 44 |

An internal gap is one or more intervening frames without a confirmed row between two observations of the same ID. These measures exclude track endings, and adjacency alone cannot establish correct identity. On the highway, ID 1 ran through all 75 frames. The eight-frame spot check found consistent IDs for the four crossing vehicles. The white truck retained ID 2 even when individual detections labelled it bus. The review does not establish a full-clip ID-switch total. [Highway contact sheet](../../ai-engine/outputs/urban-tracking-review-jykfj2s3/highway-continuity-review.jpg)

## Urban manual review

Four visually distinguishable vehicles were identified in raw frames before inspecting the predictions. The manual ID, vehicle appearance, approximate box center and image side were recorded separately from the predicted ID and class. The review covers selected observations and crossing windows from one reviewer. [Manual tracking CSV](urban_tracking_review.csv) · [Raw overview](../../ai-engine/outputs/urban-tracking-review-jykfj2s3/raw-overview-1.jpg) · [Raw crossing windows](../../ai-engine/outputs/urban-tracking-review-jykfj2s3/raw-crossing-windows.jpg)

| Manual vehicle | ByteTrack observations | Crossing review |
| --- | --- | --- |
| U01 yellow taxi | ID 3 in all reviewed frames | Left event at 2.445 s, confirmed at frame 75 |
| U02 white minivan | ID 71 in all reviewed frames | Left event at 3.650 s, confirmed at frame 113 |
| U03 bakery van | ID 115 before going out of view, ID 376 on reappearance. Overlapping boxes added IDs 146 and 175 at sampled frames 160 and 190. | Left event at 4.351 s, confirmed at frame 134. A further crossing during the unobserved interval is indeterminate. |
| U04 ambulance, used only as a visible vehicle | ID 11 in reviewed frames, with generic car/truck predictions across the clip | Left event at 10.951 s, confirmed at frame 329. The right event at 14.203 s is likely spurious. At frame 427 the detection expanded across a neighbouring bus and narrowed again by frame 430. |

Each of the four clearly reviewed left crossings had a corresponding event. The selected rows contain no confirmed missed left crossing, and there is no full-clip missed-event estimate. Both exports had zero repeated `(track_id, direction)` pairs. The overlapping bakery-van IDs show how distinct-ID totals can overcount physical vehicles even when that duplicate-event check passes. The urban camera pan and changing detector boxes also make a fixed image line an imperfect road reference. [Urban annotated frames](../../ai-engine/outputs/urban-tracking-review-jykfj2s3/annotated-sheet-2.jpg) · [Urban ID and box-merge contact sheet](../../ai-engine/outputs/urban-tracking-review-jykfj2s3/urban-continuity-review.jpg)

## Dashboard and automated checks

All 24 Python tests passed, including actual ByteTrack ID recovery after one empty frame. All four Express tests and the Vite build passed. The loopback API reported ByteTrack ready and completed a fresh tracking upload of the highway clip. React rendered the actual response in a component smoke test with 6 visible detections in the peak frame, 4 confirmed tracks in the final frame, 9 distinct IDs, class totals and 4 crossing events. Artifact requests returned the annotated JPEG, MP4 and CSVs. The dashboard uses the peak annotated JPEG as the preview and serves the MP4 as a download. Interactive browser inspection could not connect to the local preview server. [API response used in the render check](../../ai-engine/outputs/urban-tracking-review-jykfj2s3/dashboard-api-result.json)

## Reproduce

From the project root, use the existing local weights and the pinned environment.

```powershell
$python = '.\.venv\Scripts\python.exe'
$run = '.\ai-engine\main.py'
$output = '.\ai-engine\outputs\tracking-validation'
$highway = '.\ai-engine\samples\traffic-test-3s.mp4'
$urban = '.\dataset\3759222-hd_1920_1080_30fps.mp4'
& $python $run --check --track
& $python $run --input $highway --output-dir $output
& $python $run --input $highway --output-dir $output --track --line-orientation horizontal --line-position 0.65
& $python $run --input $urban --output-dir $output
& $python $run --input $urban --output-dir $output --track --line-orientation vertical --line-position 0.5
```

Verify full frame counts, then use `run.json` for performance, `tracks.csv` for per-frame IDs and class association, and `crossings.csv` for ID-direction duplicates and event times. Compare with raw footage before scoring tracking or crossing accuracy.
