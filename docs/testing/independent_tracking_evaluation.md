# Independent tracking evaluation

## Review bundle

The urban intersection clip contains 469 source frames at 1920 × 1080 and approximately 29.97 FPS. The prepared bundle contains one full-resolution JPEG per source frame, its source time, and blank reviewer and completeness fields. It was generated directly from the original video without loading YOLO26n, ByteTrack or any predictions. [Prepared manifest](../../ai-engine/outputs/tracking-evaluation/review-tu5m6rn5/frame_manifest.csv)

1. Give the reviewer the original clip and the prepared bundle. Keep the annotated video, prediction CSVs and previous spot audit out of the independent annotation pass.
2. Review frames in order. In [manual trajectory annotations](manual_trajectory_annotations.csv), make one row per visible vehicle per frame. Copy the zero-based `frame_index` and `timestamp_sec` from the manifest. Draw a tight box around the visible portion using original-image pixels and clip it to the frame. Use `x1,y1` for the upper-left corner and `x2,y2` for the lower-right corner.
3. Assign a new manual ID to each physical vehicle when first seen. Use the same ID after a temporary obstruction or re-entry when appearance and movement support the match. Omit a box while the vehicle is fully hidden. Record uncertainty in `notes` and leave ambiguous frames unreviewed until resolved. Use `car`, `motorcycle`, `bus`, or `truck` consistently by vehicle body type. Record `left`, `right`, `stationary`, or `unknown` for the urban line. Mark observed entry or exit with `yes` on the corresponding visible row. Use notes for an occlusion or a vehicle already present at the start.
4. In [crossing ground truth](crossing_ground_truth.csv), record the first confidently observed image-plane crossing per manual vehicle and direction. Use the same ID and class as in the trajectory file. The vertical line is at `x=960`. Use the visible vehicle's box center and require observed positions on opposite sides of the neutral band from `x=950.4` to `x=969.6`. Estimate the crossing point from the raw sequence and record the nearest source frame and time. Do not infer a crossing from an unobserved interval. A camera pan can move a vehicle image across this reference line, so note whether the event is caused by camera motion or unclear on the road.
5. Fill the copies of both templates in the review folder. Mark `boxes_reviewed=yes` and enter a `reviewer` only when every in-scope visible vehicle on a frame has been checked. A reviewed empty frame needs the same mark and no box rows. Mark `crossings_reviewed=yes` only after an exhaustive event pass covering that frame and set the reviewer. Leave the crossing CSV header alone when a full review explicitly confirms zero events. Preserve the original manifest rows, source times and `review.json`.

## Run the workflow

Use PowerShell from the project root. The first command creates a fresh review folder. Use that folder or the prepared bundle for the second command after a human completes the review.

```powershell
$python = '.\.venv\Scripts\python.exe'
$cli = '.\ai-engine\validate_tracking.py'
& $python -B $cli prepare --video '.\dataset\3759222-hd_1920_1080_30fps.mp4' --line-orientation vertical --line-position 0.5
$review = '.\ai-engine\outputs\tracking-evaluation\review-tu5m6rn5'
$run = '.\ai-engine\outputs\tracking-paired-2026-12-09\urban\tracking\run-h77de8td'
& $python -B $cli compare --review $review --run $run
```

The comparison checks the source name and byte size, image dimensions, FPS, coverage and counting-line settings. Completed box frames can be scored as a subset. Crossing scores require a full-clip review so that repeated traversals and predictions outside a labelled segment do not distort the event denominators. The comparison requires actual manual boxes before it writes a report and creates a new output folder for each successful run. [Metric definitions](tracking_metrics.md)

## Cases to inspect after the independent pass

| Case | Evidence from existing exports | Question for adjudication |
| --- | --- | --- |
| Bakery van reappearance | ByteTrack ID 115 is observed through frame 278 and ID 376 begins at frame 376. The earlier spot review recognized the same bakery livery. | Did a single physical vehicle reappear with a new predicted ID, and was any crossing visible over the intervening frames? |
| Bakery van overlapping boxes | IDs 115 and 146 at frame 160 overlap at IoU 0.986. IDs 115 and 175 at frame 190 overlap at IoU 0.976. Both pairs have car/truck label disagreement. | Does the raw frame support only one physical vehicle at those positions? |
| Rightward event at frame 427 | ID 11's reported center moves from x=933 at frame 425 to x=1,012 at frame 427, then returns to x=931 at frame 430. The box widens from 236 to 379 px and spans a neighbouring bus in the annotated export. | Did the vehicle itself cross the image line, or did the box merge shift its predicted center? |

The earlier 27-row audit used selected frames and inspected predictions. It remains useful for locating these cases. The independent templates contain no annotations and there is no final accuracy report. [Earlier validation](tracking_validation.md) · [Annotated case frames](../../ai-engine/outputs/urban-tracking-review-jykfj2s3/urban-continuity-review.jpg)
