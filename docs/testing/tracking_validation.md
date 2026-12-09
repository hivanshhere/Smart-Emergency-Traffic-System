# Tracking validation

## Local footage and runtime

The baseline uses the existing 75-frame `ai-engine/samples/traffic-test-3s.mp4` highway excerpt. The longer `vehicles.mp4` sample is from the same camera and recording. Three frames from each of the 11 local `dataset/` clips were inspected. `3759222-hd_1920_1080_30fps.mp4` shows a busy urban intersection and is a candidate for independent urban testing. The emergency response compilation shows mixed road users and camera cuts. Sustained heavy fixed-camera traffic and coverage of all four vehicle classes still need review. No footage was downloaded.

The project environment has Ultralytics 8.4.220, PyTorch 2.15.0 CPU and OpenCV 4.14.0.94. The bundled `bytetrack.yaml` and detection-index return format were checked against the installed source. The local environment lacks `lap`, so the runtime check reports tracking unavailable. A real-video tracking count, real ID continuity under occlusion and independent accuracy are pending.

## Performance

The existing YOLO26n weights, CPU, confidence 0.25, image size 640 and interval 1 were used for the local detection-only rerun. Processing FPS and mean frame time include decoding, inference, annotation and export, excluding model setup.

| Run on the highway excerpt | Processed frames | Processing FPS | Mean ms/frame | Distinct track IDs | Crossing events |
| --- | ---: | ---: | ---: | ---: | ---: |
| Prior detection baseline | 75 | 6.24 | 160.23 | Unavailable | Unavailable |
| Current detection-only rerun | 75 | 4.34 | 230.22 | Unavailable | Unavailable |
| YOLO26n and ByteTrack | Pending | Unavailable | Unavailable | Unavailable | Unavailable |

The completed rerun recorded 331 detections across frames and a peak of 6 visible detections. Its evidence is under `ai-engine/outputs/tracking-validation/run-rxr98ra5/`. An earlier rerun ended after 8 frames with OpenCV decoder timeout warnings and was excluded. The prior 6.24 FPS result is historical context. Tracking overhead requires a completed tracking run on this clip under matched conditions. [Historical detection benchmark](performance_results.md)

The loopback API also completed a detection-only upload of the independent urban-intersection clip. It processed all 469 frames at 10.21 FPS (97.93 ms/frame), with a peak of 11 visible detections and 2,586 detections across frames. This confirms the upload, Python worker, result and preview routes on a separate source. An explicit tracking request returned HTTP 503 with the dependency message.

The automated suite passed 23 Python tests and four backend tests, with one Python runtime test skipped due to the missing `lap` dependency. The frontend production build passed. The skipped test checks ID continuity across a short sequence with one empty frame using actual ByteTrack.

## Repeatable comparison

```powershell
$clip = '.\ai-engine\samples\traffic-test-3s.mp4'
.\.venv\Scripts\python.exe .\ai-engine\main.py --check --track
.\.venv\Scripts\python.exe .\ai-engine\main.py --input $clip --output-dir .\ai-engine\outputs\tracking-validation
.\.venv\Scripts\python.exe .\ai-engine\main.py --input $clip --output-dir .\ai-engine\outputs\tracking-validation --track --line-orientation horizontal --line-position 0.5
```

Verify both runs processed 75 frames. Compare `metrics.performance` in both `run.json` files and subtract detection-only mean frame time from tracking mean frame time. The tracking file also records `tracking.association_mean_ms` for the ByteTrack call and ID mapping. Compare observed IDs, direction and counted events against manual labels before drawing accuracy conclusions.
