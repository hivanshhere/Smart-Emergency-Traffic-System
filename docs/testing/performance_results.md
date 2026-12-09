# Vehicle detection performance

Measurements were made on 28 November 2026 using Windows build 26320 with an AMD Ryzen 7 5825U and 16 logical CPUs. The local runtime used Python 3.14.3, Ultralytics 8.4.220, OpenCV 4.14.0.94 and PyTorch 2.15.0 CPU. Both runs used the existing YOLO26n checkpoint, confidence 0.25, image size 640 and interval 1. Source frames were 3,840 × 2,160 at 25 FPS. The excerpt was re-encoded, so its detections may differ slightly from the same timestamps in the original.

## Timing and peak count

| Local video | Frames processed | Processing elapsed | Processing FPS | Mean ms/frame | Model setup | Mean process CPU share | Peak visible |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `vehicles.mp4` | 538 | 69.50 s | 7.74 | 129.18 ms | 5.47 s | 48.15% | 6 |
| `traffic-test-3s.mp4` | 75 | 12.02 s | 6.24 | 160.23 ms | 3.71 s | 38.96% | 6 |

Processing time starts after model setup and initial decode. It covers the frame loop, inference, annotation, CSV output, video encoding, and preview export. It includes first-inference warm-up and is separate from the video's playback rate. CPU share is the Python process CPU time divided by elapsed time and 16 logical CPUs. It estimates the share of total logical CPU capacity used by this process during the measured window. It is not a machine-wide utilization sample. Each row is one measured run. Both were slower than the 25 FPS input rate.

## Vehicle detections

| Local video | Car | Motorcycle | Bus | Truck | Total frame detections |
| --- | ---: | ---: | ---: | ---: | ---: |
| `vehicles.mp4` | 1,271 | 0 | 59 | 284 | 1,614 |
| `traffic-test-3s.mp4` | 246 | 0 | 14 | 71 | 331 |

A vehicle can appear in multiple frames. Counts are frame detections and may include classification errors. The foreground ground-truth review covers cars and trucks. The full-clip bus predictions await a labelled bus sample.

## Confidence distribution

| Local video | 0–<0.25 | 0.25–<0.50 | 0.50–<0.75 | 0.75–1.00 | Min / mean / max |
| --- | ---: | ---: | ---: | ---: | --- |
| `vehicles.mp4` | 0 | 401 | 906 | 307 | 0.250 / 0.610 / 0.879 |
| `traffic-test-3s.mp4` | 0 | 56 | 167 | 108 | 0.250 / 0.655 / 0.877 |

The bins describe retained prediction confidence after the configured filter. They do not measure how often classifications were correct.

Run manifests, annotated exports and CSVs are in `ai-engine/outputs/benchmarks/run-jr1hnjb0/` and `ai-engine/outputs/benchmarks/run-wkx2y3qf/`. The checkpoint SHA-256 remained `9B09CC8BF347F0FC8A5F7657480587F25DB09B34BF33B0652110FB03A8AD4FEF`.

## Matched YOLO26n and ByteTrack runs

Measurements on 9 December 2026 used Windows 11 build 26320, AMD Ryzen 7 5825U, 16 logical CPUs, CPython 3.14.3 AMD64, Ultralytics 8.4.220, PyTorch 2.15.0 CPU, OpenCV 4.14.0.94 and lap 0.5.14. Within each pair, detection and tracking used the same video, checkpoint, CPU, confidence 0.25, image size 640 and interval 1. Both exported OpenCV MP4 and CSVs. The tracking mode added annotation overlays and tracking CSVs. The processing timer excludes model setup and the first frame read, and includes inference warm-up, the frame loop and exports.

| Source | Mode | Frames | Processing elapsed | FPS | Mean ms/frame | Association ms/frame |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Highway, 3840 × 2160 at 25 FPS | Detection | 75 | 17.44 s | 4.30 | 232.48 | — |
| Highway, same clip | ByteTrack | 75 | 27.29 s | 2.75 | 363.87 | 1.90 |
| Urban, 1920 × 1080 at 29.97 FPS | Detection | 469 | 85.51 s | 5.48 | 182.32 | — |
| Urban, same clip | ByteTrack | 469 | 51.44 s | 9.12 | 109.69 | 1.82 |

Tracking-minus-detection elapsed time per frame was +131.40 ms on the highway and −72.64 ms on the urban clip. Each pair was measured once on a shared workstation. A separate API highway tracking run reached 6.41 FPS. The timed ByteTrack call and ID mapping averaged 1.90 and 1.82 ms/frame respectively. The wall-time differences also reflect work outside association and varied CPU throughput. Matched repeated runs on an idle machine are needed to estimate overall tracking overhead reliably.

Raw runs are under `ai-engine/outputs/tracking-paired-2026-12-09/`. The highway runs are `highway/detection/run-7t23mh1q` and `highway/tracking/run-_wbgcsig`. The urban runs are `urban/detection/run-z8em2682` and `urban/tracking/run-h77de8td`. [Tracking and crossing review](tracking_validation.md)
