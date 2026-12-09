# Tracking metric definitions

## Matching

On each completed frame, the evaluator matches human boxes to YOLO detections and to confirmed ByteTrack boxes in two separate passes. It uses the existing IoU implementation and the installed `lap` solver for one-to-one assignments. It first maximizes the number of matches at or above the IoU threshold (default 0.50), then maximizes total IoU. Matching ignores class so class disagreements and identity changes stay visible in the report. Close or overlapping boxes can make the spatial assignment ambiguous. Inspect the listed cases before treating a computed switch as confirmed ground truth.

## Trajectory and count metrics

| Metric | Calculation |
| --- | --- |
| Detector and tracker misses | Unmatched manual boxes versus `detections.csv` and `tracks.csv`, respectively. Unmatched predicted boxes are false positives for that pass. |
| Class disagreements | Matched confirmed boxes whose predicted class differs from the fixed manual class. |
| ID switches | On a continuous reviewed span, consecutive matched observations of the same manual ID carry different predicted IDs. A switch after a gap in manual visibility is flagged. An unreviewed span resets the comparison. |
| Fragmentations | A continuously visible manual trajectory changes from matched to unmatched and then returns to matched. Manual visibility gaps and review gaps end the streak. |
| Adjacent continuity | Same-ID confirmed matches in adjacent source frames divided by all reviewed adjacent pairs in which the same vehicle is visible. Misses and switches reduce continuity. |
| Incorrect identity associations | The global one-to-one manual/predicted ID assignment maximizes the number of supported matched observations. The remaining spatial matches are identity disagreements under that alignment. One predicted ID matched to several manual IDs is also listed explicitly. |
| Distinct-count error | Distinct confirmed IDs minus distinct manual vehicles over the same reviewed frames, with absolute error and class breakdown. Each predicted ID contributes once using its most frequent class in the reviewed frames. |
| Overlapping extra IDs | If an extra predicted box overlaps exactly one already matched manual box at the same IoU threshold, the report records that overlap separately and includes it as candidate evidence of another ID for that manual vehicle. |

These are evaluation-specific definitions. Identity disagreement includes the effect of fragmentation under the global assignment. Adjacent continuity alone cannot establish the identity of an unobserved vehicle. A distinct-count error of zero can hide offsetting undercounts and overcounts.

## Crossing metrics

Crossings are scored after all frames have been reviewed for boxes and events. For each predicted crossing, the evaluator looks for manual identity evidence within the chosen time tolerance of its estimated timestamp or on its confirmation frame. Evidence comes from the matched boxes and the unambiguous extra overlaps described above. Missing or conflicting evidence leaves the event identity unresolved. A predicted event and a manual event must agree on identity and direction within the time tolerance (default 0.35 seconds). One-to-one matching maximizes the number of events matched, then favours smaller time errors.

- **TP** is a matched event. **FP** and **FN** are unmatched predicted and manual events respectively. Unresolved predictions in the fully reviewed clip are included in FP and listed separately for adjudication.
- **Precision** is TP divided by TP + FP. **Recall** is TP divided by TP + FN. An empty denominator produces an unavailable value in the report.
- A **duplicate physical-direction event** is each extra predicted event attributed to the same manual vehicle and direction, even if ByteTrack emitted different IDs. Unresolved identities cannot contribute to that duplicate total. The report also lists repeated tracker-ID and direction pairs independently.

The source uses a fixed line in the image and the urban camera pans. The resulting scores describe agreement on that image line. A road-fixed line needs a static camera or camera-motion compensation and its own independent review.

## Repeated end-to-end benchmark

On 9 December 2026, three detection and three tracking runs per clip completed on Windows 11 build 26320 with an AMD Ryzen 7 5825U (16 logical CPUs), Python 3.14.3 x64, Ultralytics 8.4.220, PyTorch 2.15.0 CPU, OpenCV 4.14.0.94 and lap 0.5.14. Runs were sequential. Detection ran first in trials 1 and 3, and tracking ran first in trial 2. The same existing weight file, CPU device, confidence 0.25, image size 640 and interval 1 were used. Tracking used the previous lines, highway horizontal 65% and urban vertical 50%.

The elapsed times include frame processing, inference warm-up, annotation and exports and exclude model setup and first-frame acquisition. Values are means ± sample standard deviations across three runs. Each run processed all source frames.

| Clip | Mode | Frames | Processing FPS | Mean ms/frame | Total processing s |
| --- | --- | ---: | ---: | ---: | ---: |
| Highway | Detection only | 75 | 6.34 ± 0.07 | 157.66 ± 1.62 | 11.82 ± 0.12 |
| Highway | Tracking | 75 | 6.54 ± 0.18 | 152.96 ± 4.16 | 11.47 ± 0.31 |
| Urban | Detection only | 469 | 13.66 ± 0.56 | 73.29 ± 2.95 | 34.37 ± 1.39 |
| Urban | Tracking | 469 | 12.95 ± 0.26 | 77.25 ± 1.53 | 36.23 ± 0.72 |

The urban paired difference (tracking minus detection) averaged **+3.96 ms/frame**, with individual differences from +1.13 to +5.61. The highway averaged **−4.70 ms/frame**, with differences from −9.49 to −0.65. The observed highway timing is a workload result from a short clip on a shared workstation. These runs do not establish a general tracking speedup. The paired difference measures the full pipeline, including extra outputs.

Frame and detection CSVs were byte-identical between modes within every pair. Tracking and crossing CSVs were also byte-identical within each clip across all three tracking runs. Each highway tracking run reported 9 IDs and 4 events. Each urban run reported 89 IDs and 7 events. Reproducibility of those outputs does not establish agreement with independently reviewed vehicles. [Trial values, settings, and run paths](../../ai-engine/outputs/tracking-repeat-93109525/summary.json) · [Earlier benchmark](performance_results.md)
